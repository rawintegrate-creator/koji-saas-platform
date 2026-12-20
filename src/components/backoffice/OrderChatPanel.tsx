import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Lock,
  MessageCircle,
  RotateCcw,
  Send,
} from 'lucide-react';
import { OrderStatus, formatKojiDateTime } from '../../data/kojiOpsData';
import {
  type UnifiedChatMessage,
  fetchOrderChatMessages,
  markOrderChatRead,
  sendOrderChatMessage,
} from '../../services/chatService';
import { subscribeLiveEvents } from '../../services/opsSyncService';

interface OrderChatPanelProps {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  currentUserUid?: string;
  senderName: string;
  senderRole: 'customer' | 'staff';
  darkTheme?: boolean;
  portalToken?: string | null;
}

const CUSTOMER_QUICK_REPLIES = [
  'Pesanan saya sudah jadi?',
  'Tolong less sugar / less ice ya',
  'Sudah saya bayar QRIS, mohon cek',
];

const STAFF_QUICK_REPLIES = [
  'Pesanan sedang kami buatkan ya Kak',
  'Pesanan sudah siap diambil di Bar',
  'Mohon maaf stok menu habis, berkenan diganti?',
];

export function OrderChatPanel({
  orderId,
  orderNumber,
  orderStatus,
  currentUserUid,
  senderName,
  senderRole,
  darkTheme = false,
  portalToken = null,
}: OrderChatPanelProps) {
  const [messages, setMessages] = useState<UnifiedChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isActiveChat =
    orderStatus === 'pending' || orderStatus === 'preparing' || orderStatus === 'ready';

  const effectiveUid = currentUserUid || `${senderRole}-${orderNumber || orderId}`;
  const effectiveName = (senderName || (senderRole === 'staff' ? 'Barista Koji' : 'Pelanggan'))
    .trim()
    .slice(0, 80);

  const loadMessages = useCallback(async () => {
    if (!orderId) return;
    try {
      const serverList = await fetchOrderChatMessages(orderId, {
        bearerToken: portalToken,
        orderNumber,
        senderUid: effectiveUid,
      });
      setMessages((prev) => {
        // Keep failed/sending optimistic bubbles that aren't on the server yet
        const serverIds = new Set(serverList.map((m) => m.clientMsgId || m.id));
        const pendingLocal = prev.filter(
          (m) =>
            (m.status === 'sending' || m.status === 'failed') &&
            (!m.clientMsgId || !serverIds.has(m.clientMsgId))
        );
        return [...serverList, ...pendingLocal].sort((a, b) => a.createdAt - b.createdAt);
      });
      setChatError(null);
      setConnected(true);
      if (serverList.some((m) => m.senderRole !== senderRole && m.status !== 'read')) {
        void markOrderChatRead(
          orderId,
          { readerRole: senderRole, readerUid: effectiveUid, orderNumber },
          portalToken
        );
      }
    } catch {
      setConnected(false);
    }
  }, [orderId, orderNumber, effectiveUid, portalToken, senderRole]);

  useEffect(() => {
    if (!orderId) return;
    void loadMessages();

    const unsub = subscribeLiveEvents(
      {
        connected: () => setConnected(true),
        'chat:message': (payload) => {
          if (payload.orderId !== orderId) return;
          const incoming = payload.message as UnifiedChatMessage | undefined;
          if (!incoming || !incoming.id) {
            void loadMessages();
            return;
          }
          setMessages((prev) => {
            const existsIdx = prev.findIndex(
              (m) =>
                m.id === incoming.id ||
                (Boolean(incoming.clientMsgId) && m.clientMsgId === incoming.clientMsgId)
            );
            if (existsIdx !== -1) {
              const copy = [...prev];
              copy[existsIdx] = incoming;
              return copy;
            }
            return [...prev, incoming].sort((a, b) => a.createdAt - b.createdAt);
          });
          if (incoming.senderRole !== senderRole) {
            void markOrderChatRead(
              orderId,
              { readerRole: senderRole, readerUid: effectiveUid, orderNumber },
              portalToken
            );
          }
        },
        'chat:read': (payload) => {
          if (payload.orderId !== orderId) return;
          const readerRole = payload.readerRole as 'customer' | 'staff' | undefined;
          if (!readerRole) return;
          setMessages((prev) =>
            prev.map((m) =>
              m.senderRole !== readerRole ? { ...m, status: 'read' } : m
            )
          );
        },
      },
      {
        onReconnect: () => {
          setConnected(true);
          void loadMessages();
        },
      }
    );

    return () => unsub();
  }, [orderId, orderNumber, effectiveUid, senderRole, portalToken, loadMessages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const sendMessage = async (msgText: string, retryClientMsgId?: string) => {
    const clean = msgText.trim().slice(0, 500);
    if (!clean || !isActiveChat || sending) return;
    setSending(true);
    setChatError(null);

    const clientMsgId =
      retryClientMsgId || `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: UnifiedChatMessage = {
      id: clientMsgId,
      clientMsgId,
      orderId,
      senderUid: effectiveUid,
      senderName: effectiveName,
      senderRole,
      text: clean,
      status: 'sending',
      createdAt: Date.now(),
    };

    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.clientMsgId === clientMsgId);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], status: 'sending' };
        return copy;
      }
      return [...prev, optimistic];
    });
    if (!retryClientMsgId) setText('');

    try {
      const saved = await sendOrderChatMessage(
        orderId,
        {
          clientMsgId,
          senderUid: effectiveUid,
          senderName: effectiveName,
          senderRole,
          text: clean,
          orderNumber,
        },
        portalToken
      );
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === saved.id || m.clientMsgId === saved.clientMsgId);
        if (!exists) return [...prev, saved].sort((a, b) => a.createdAt - b.createdAt);
        return prev.map((m) =>
          m.id === saved.id || m.clientMsgId === clientMsgId ? saved : m
        );
      });
      setConnected(true);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, status: 'failed' } : m))
      );
      setChatError(
        err instanceof Error ? err.message : 'Gagal mengirim pesan. Ketuk ulang untuk coba lagi.'
      );
    } finally {
      setSending(false);
    }
  };

  const quickReplies = senderRole === 'staff' ? STAFF_QUICK_REPLIES : CUSTOMER_QUICK_REPLIES;

  const renderStatusIcon = (status: UnifiedChatMessage['status']) => {
    if (status === 'sending') return <Clock className="w-3 h-3 opacity-60" />;
    if (status === 'failed') return <AlertCircle className="w-3 h-3 text-red-500" />;
    if (status === 'read') return <CheckCheck className="w-3 h-3 text-emerald-500" />;
    if (status === 'delivered') return <CheckCheck className="w-3 h-3 opacity-55" />;
    return <Check className="w-3 h-3 opacity-55" />;
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 ${
        darkTheme
          ? 'bg-black/30 border-[#F7F6F2]/15 text-[#F7F6F2]'
          : 'bg-[#F7F6F2]/60 border-[#14261C]/12 text-[#14261C]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <MessageCircle className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>Chat Order {orderNumber}</span>
        </div>
        {isActiveChat ? (
          <span
            className={`text-[11px] font-mono px-2 py-0.5 rounded-full font-semibold ${
              connected
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
            }`}
          >
            {connected ? 'Aktif Real-Time' : 'Menyambung...'}
          </span>
        ) : (
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-neutral-500/15 opacity-75 inline-flex items-center gap-1">
            <Lock className="w-2.5 h-2.5" /> Arsip Selesai
          </span>
        )}
      </div>

      {/* Messages List */}
      <div
        ref={scrollRef}
        className={`max-h-52 overflow-y-auto space-y-2 rounded-lg p-2.5 ${
          darkTheme ? 'bg-black/30' : 'bg-white/80 border border-[#14261C]/8'
        }`}
      >
        {messages.length === 0 ? (
          <div className="text-[11px] opacity-65 text-center py-3">
            {isActiveChat
              ? senderRole === 'customer'
                ? 'Tanyakan progres atau konfirmasi pesanan langsung ke Barista/Kasir Koji Space.'
                : 'Kirim pesan konfirmasi ke pelanggan (misal: "Pesanan sudah jadi!").'
              : 'Tidak ada riwayat chat untuk pesanan ini.'}
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.senderRole === senderRole;
            return (
              <div
                key={m.clientMsgId || m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug ${
                    isMine
                      ? m.status === 'failed'
                        ? 'bg-red-700 text-white rounded-br-xs'
                        : 'bg-[#14261C] text-[#F7F6F2] rounded-br-xs'
                      : darkTheme
                      ? 'bg-white/15 text-[#F7F6F2] rounded-bl-xs'
                      : 'bg-white text-[#14261C] border border-[#14261C]/10 rounded-bl-xs'
                  }`}
                >
                  <div className="text-[11px] font-mono opacity-70 mb-0.5">
                    {m.senderName} · {m.senderRole === 'staff' ? 'Tim Koji' : 'Pemesan'}
                  </div>
                  <div className="break-words">{m.text}</div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono opacity-60 mt-0.5 px-1">
                  <span>{formatKojiDateTime(m.createdAt)}</span>
                  {isMine && renderStatusIcon(m.status)}
                  {isMine && m.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(m.text, m.clientMsgId)}
                      className="text-red-600 font-bold inline-flex items-center gap-0.5 underline cursor-pointer bg-transparent border-0 p-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5" /> Ulangi
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {chatError && (
        <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
          {chatError}
        </div>
      )}

      {isActiveChat ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {quickReplies.map((qr) => (
              <button
                key={qr}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(qr)}
                className={`text-[11px] px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  darkTheme
                    ? 'border-[#F7F6F2]/20 bg-white/8 hover:bg-white/15 text-[#F7F6F2]'
                    : 'border-[#14261C]/20 bg-white hover:bg-[#14261C] hover:text-[#F7F6F2] text-[#14261C]'
                }`}
              >
                {qr}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(text);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                senderRole === 'staff'
                  ? 'Ketik info untuk pelanggan...'
                  : 'Tulis pesan ke Barista / Kasir...'
              }
              className={`flex-1 px-3 py-2 rounded-full text-xs focus:outline-none ${
                darkTheme
                  ? 'bg-black/40 border border-[#F7F6F2]/20 text-[#F7F6F2] placeholder:text-[#F7F6F2]/40'
                  : 'bg-white border border-[#14261C]/15 text-[#14261C]'
              }`}
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="px-3.5 py-2 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </>
      ) : (
        <div className="text-[11px] opacity-65 text-center py-1">
          Chat otomatis ditutup karena pesanan berstatus {orderStatus}.
        </div>
      )}
    </div>
  );
}
