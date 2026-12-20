import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Lock, MessageCircle, Send } from 'lucide-react';
import {
  OrderChatMessage,
  OrderStatus,
  formatKojiDateTime,
} from '../data/kojiData';
import { OperationType, db, handleFirestoreError } from '../firebase';

interface OrderChatPanelProps {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  currentUserUid?: string;
  senderName: string;
  senderRole: 'customer' | 'staff';
  darkTheme?: boolean;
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
}: OrderChatPanelProps) {
  const [messages, setMessages] = useState<OrderChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isActiveChat =
    orderStatus === 'pending' || orderStatus === 'preparing' || orderStatus === 'ready';

  useEffect(() => {
    if (!orderId || !currentUserUid) return;
    const msgQ = query(
      collection(db, 'orders', orderId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      msgQ,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrderChatMessage, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `orders/${orderId}/messages`);
      }
    );
    return () => unsub();
  }, [orderId, currentUserUid]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const sendMessage = async (msgText: string) => {
    const clean = msgText.trim().slice(0, 500);
    if (!clean || !currentUserUid || !isActiveChat || sending) return;
    setSending(true);
    setChatError(null);
    const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'orders', orderId, 'messages', messageId), {
        id: messageId,
        orderId,
        senderUid: currentUserUid,
        senderName: (senderName || (senderRole === 'staff' ? 'Barista Koji' : 'Pelanggan'))
          .trim()
          .slice(0, 80),
        senderRole,
        text: clean,
        createdAt: serverTimestamp(),
      });
      setText('');
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `orders/${orderId}/messages/${messageId}`
        );
      } catch (wrapped) {
        setChatError(
          wrapped instanceof Error
            ? 'Gagal mengirim pesan. Pastikan order masih aktif.'
            : 'Gagal mengirim pesan.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  const quickReplies = senderRole === 'staff' ? STAFF_QUICK_REPLIES : CUSTOMER_QUICK_REPLIES;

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
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
            Aktif Real-Time
          </span>
        ) : (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-500/15 opacity-75 inline-flex items-center gap-1">
            <Lock className="w-2.5 h-2.5" /> Arsip Selesai
          </span>
        )}
      </div>

      {/* Messages List */}
      <div
        ref={scrollRef}
        className={`max-h-48 overflow-y-auto space-y-2 rounded-lg p-2.5 ${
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
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug ${
                    isMine
                      ? 'bg-[#14261C] text-[#F7F6F2] rounded-br-xs'
                      : darkTheme
                      ? 'bg-white/15 text-[#F7F6F2] rounded-bl-xs'
                      : 'bg-white text-[#14261C] border border-[#14261C]/10 rounded-bl-xs'
                  }`}
                >
                  <div className="text-[10px] font-mono opacity-70 mb-0.5">
                    {m.senderName} · {m.senderRole === 'staff' ? 'Tim Koji' : 'Pemesan'}
                  </div>
                  <div>{m.text}</div>
                </div>
                <span className="text-[9px] font-mono opacity-50 mt-0.5 px-1">
                  {formatKojiDateTime(m.createdAt)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {chatError && (
        <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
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
                onClick={() => sendMessage(qr)}
                className={`text-[10px] px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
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
              sendMessage(text);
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
