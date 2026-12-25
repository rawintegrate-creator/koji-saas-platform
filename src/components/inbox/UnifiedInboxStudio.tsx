import React, { useEffect, useState } from 'react';
import { MessageSquare, Plus, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import type { SaasApiClient } from '../../services/saasApi';

export function UnifiedInboxStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [channels, setChannels] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [selectedConv, setSelectedConv] = useState<any>(null);
  const [replyText, setReplyText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ customerName: '', subject: '', channel: 'website_chat', message: '' });

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.inboxOverview();
      setChannels(res.channels || []);
      setConversations(res.conversations || []);
    } finally {
      setLoading(false);
    }
  };

  const loadThread = async (id: string) => {
    setSelectedId(id);
    const res = await api.getConversationMessages(id);
    setSelectedConv(res.conversation);
    setMessages(res.messages || []);
  };

  useEffect(() => {
    void loadOverview();
    setSelectedId(null);
    setSelectedConv(null);
    setMessages([]);
  }, [tenantSlug]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    await api.sendInboxMessage(selectedId, replyText.trim(), isInternal);
    setReplyText('');
    await loadThread(selectedId);
    await loadOverview();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Unified Inbox</h1>
          <p className="text-sm text-zinc-500">
            Tenant-scoped conversations across website, order chat, and external channels. External channels stay honestly marked <strong>Not Configured</strong> until live credentials are supplied.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void loadOverview()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh
          </button>
          <button type="button" onClick={() => setShowNew(!showNew)} className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />New Thread
          </button>
        </div>
      </div>

      {/* Honest Channel Connection Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {channels.map((ch) => (
          <div key={ch.id} className="koji-saas-card p-3">
            <div className="text-xs font-semibold text-zinc-900 truncate">{ch.display_name}</div>
            <span className={`koji-saas-badge mt-1.5 ${ch.status === 'active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-zinc-100 text-zinc-500 border-zinc-200'}`}>
              {ch.status.replace(/_/g, ' ')}
            </span>
          </div>
        ))}
      </div>

      {showNew && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await api.createConversation(newForm);
            setShowNew(false);
            setNewForm({ customerName: '', subject: '', channel: 'website_chat', message: '' });
            await loadOverview();
            await loadThread(res.id);
          }}
          className="koji-saas-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
        >
          <input required className="koji-saas-input" placeholder="Customer name" value={newForm.customerName} onChange={(e) => setNewForm({ ...newForm, customerName: e.target.value })} />
          <input className="koji-saas-input" placeholder="Subject" value={newForm.subject} onChange={(e) => setNewForm({ ...newForm, subject: e.target.value })} />
          <select className="koji-saas-input" value={newForm.channel} onChange={(e) => setNewForm({ ...newForm, channel: e.target.value })}>
            <option value="website_chat">Website Chat</option>
            <option value="order_chat">Order Chat</option>
          </select>
          <input required className="koji-saas-input" placeholder="Initial message" value={newForm.message} onChange={(e) => setNewForm({ ...newForm, message: e.target.value })} />
          <button type="submit" className="koji-saas-btn-primary px-4 py-2 sm:col-span-4 w-fit">Create Conversation</button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[420px]">
        <div className="koji-saas-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-zinc-200 text-xs font-semibold text-zinc-700">
            Conversations ({conversations.length})
          </div>
          <div className="divide-y divide-zinc-100 overflow-y-auto flex-1">
            {conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">No conversations yet.</div>
            ) : conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void loadThread(c.id)}
                className={`w-full text-left p-3.5 hover:bg-zinc-50 transition-colors ${selectedId === c.id ? 'bg-[#596B42]/10 border-l-2 border-[#596B42]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 truncate">{c.customer_name}</span>
                  <span className="koji-saas-badge bg-zinc-100 text-zinc-600">{c.status}</span>
                </div>
                <div className="text-[11px] text-zinc-500 truncate mt-0.5">{c.subject}</div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">{c.last_message_preview}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="koji-saas-card lg:col-span-2 flex flex-col overflow-hidden">
          {!selectedConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-zinc-400">
              <MessageSquare className="w-8 h-8 mb-2 opacity-50" />
              <p className="text-sm font-medium text-zinc-600">Select a conversation</p>
              <p className="text-xs mt-1">Reply to customers, leave internal team notes, or escalate with SLA tracking.</p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-sm font-bold text-zinc-900">{selectedConv.customer_name}</div>
                  <div className="text-[11px] text-zinc-500">{selectedConv.channel} · {selectedConv.subject}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => { await api.updateConversation(selectedConv.id, { status: 'escalated' }); await loadThread(selectedConv.id); await loadOverview(); }}
                    className="koji-saas-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1 text-red-700"
                  >
                    <ShieldAlert className="w-3 h-3" />Escalate
                  </button>
                  <button
                    type="button"
                    onClick={async () => { await api.updateConversation(selectedConv.id, { status: 'resolved' }); await loadThread(selectedConv.id); await loadOverview(); }}
                    className="koji-saas-btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    Resolve
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-zinc-50/40">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[82%] p-3 rounded-xl text-xs ${
                      m.is_internal_note
                        ? 'bg-amber-50 border border-amber-200 text-amber-900 ml-auto'
                        : m.sender_type === 'staff'
                        ? 'bg-zinc-900 text-white ml-auto'
                        : 'bg-white border border-zinc-200 text-zinc-800'
                    }`}
                  >
                    <div className="text-[10px] opacity-70 mb-1">
                      {m.sender_name} {m.is_internal_note ? '(Internal Note)' : ''} · {new Date(m.created_at).toLocaleTimeString()}
                    </div>
                    <div>{m.body}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSend} className="p-3 border-t border-zinc-200 bg-white space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <label className="inline-flex items-center gap-1.5 text-zinc-600 cursor-pointer">
                    <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                    Post as internal team note
                  </label>
                </div>
                <div className="flex gap-2">
                  <input className="koji-saas-input text-xs" placeholder={isInternal ? 'Write internal note...' : 'Reply to customer...'} value={replyText} onChange={(e) => setReplyText(e.target.value)} />
                  <button type="submit" className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0">
                    <Send className="w-3.5 h-3.5" />Send
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
