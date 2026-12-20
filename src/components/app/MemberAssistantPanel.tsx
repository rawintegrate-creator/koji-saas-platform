import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Headphones,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  knowledgeService,
  type MemberKnowledgeMessage,
} from '../../services/knowledgeService';

const MEMBER_QUICK_PROMPTS = [
  'Berapa diskon & benefit tiap tier member?',
  'Bagaimana cara kerja Habit Pass & Full Circle?',
  'Bagaimana aturan program referral teman?',
  'Bagaimana cara tukar Poin Koji menjadi voucher?',
];

export function MemberAssistantPanel({
  memberName,
  onSwitchToBarista,
}: {
  memberName?: string;
  onSwitchToBarista: () => void;
}) {
  const [messages, setMessages] = useState<MemberKnowledgeMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isServerAuth, setIsServerAuth] = useState(false);
  const [feedbackBusyId, setFeedbackBusyId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const delayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (delayTimerRef.current !== null) {
        window.clearTimeout(delayTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    knowledgeService
      .getMemberHistory()
      .then((res) => {
        if (!active) return;
        setMessages(res.messages || []);
        setIsServerAuth(Boolean(res.authenticated));
      })
      .catch(() => {
        if (!active) return;
        setMessages([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const waitRemaining = async (startedAt: number, targetMs: number) => {
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(0, targetMs - elapsed);
    if (remaining <= 0) return;
    await new Promise<void>((resolve) => {
      delayTimerRef.current = window.setTimeout(() => {
        delayTimerRef.current = null;
        resolve();
      }, remaining);
    });
  };

  const askQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;

    const lastAssistantWithSources = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.sources && m.sources.length > 0);
    const lastSourceIds = lastAssistantWithSources?.sources?.map((s) => s.id);
    const turnIndex = messages.filter((m) => m.role === 'user').length;

    const tempUser: MemberKnowledgeMessage = {
      id: `tmp-u-${Date.now()}`,
      role: 'user',
      text: q,
      createdAt: Date.now(),
    };
    setMessages((prev) => [...prev, tempUser]);
    setInput('');
    setLoading(true);
    const startedAt = Date.now();

    try {
      const res = await knowledgeService.ask(q, 'member', { lastSourceIds, turnIndex });
      const targetDelay = typeof res.typingDelayMs === 'number' ? res.typingDelayMs : 850;
      await waitRemaining(startedAt, targetDelay);
      if (!mountedRef.current) return;
      if (Array.isArray(res.history) && res.history.length > 0) {
        setMessages(res.history);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `tmp-a-${Date.now()}`,
            role: 'assistant',
            text: res.answer,
            answered: res.answered,
            sources: res.sources,
            followUps: res.followUps,
            logId: res.logId,
            feedback: null,
            createdAt: Date.now(),
          },
        ]);
      }
    } catch (err) {
      await waitRemaining(startedAt, 550);
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi Asisten Bantuan.';
      setMessages((prev) => [
        ...prev,
        {
          id: `tmp-e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          answered: false,
          createdAt: Date.now(),
        },
      ]);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleFeedback = async (msg: MemberKnowledgeMessage, value: 'helpful' | 'unhelpful') => {
    if (!msg.logId || feedbackBusyId) return;
    setFeedbackBusyId(msg.logId);
    try {
      await knowledgeService.submitFeedback(msg.logId, value);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedback: value } : m))
      );
    } catch {
      // ignore gracefully if unauthenticated preview session
    } finally {
      setFeedbackBusyId(null);
    }
  };

  const handleClearHistory = async () => {
    if (!isServerAuth) {
      setMessages([]);
      return;
    }
    try {
      await knowledgeService.clearMemberHistory();
      setMessages([]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col min-h-[62vh] lg:min-h-[520px] rounded-[22px] bg-white border border-koji-border shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-koji-sage/75 border-b border-koji-sage-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-koji-green text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-koji-amber-soft" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-koji-forest truncate">
              Asisten Bantuan My Koji
            </p>
            <p className="inline-flex items-center gap-1 text-[11px] text-koji-green/80 truncate">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              {isServerAuth
                ? 'Akses Publik + Member · Riwayat Tersimpan'
                : 'Berbasis Knowledge Base Resmi'}
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearHistory}
            title="Bersihkan riwayat percakapan"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-koji-border text-[11px] font-medium text-koji-ink/70 hover:text-red-700 hover:border-red-200 transition-colors shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden sm:inline">Bersihkan</span>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-koji-canvas/60">
        {loadingHistory ? (
          <div className="h-32 flex items-center justify-center gap-2 text-xs text-koji-ink/60">
            <Loader2 className="w-4 h-4 animate-spin text-koji-green" />
            Memuat riwayat percakapan...
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl bg-white border border-koji-border p-4 space-y-3">
            <div className="space-y-1">
              <p className="font-display font-bold text-sm text-koji-forest">
                Halo Koji People{memberName ? `, ${memberName}` : ''}! 👋
              </p>
              <p className="text-xs text-koji-ink/75 leading-relaxed">
                Ada yang bisa KOJI Assist bantu hari ini? Tanya seputar Poin Koji, benefit tier, Habit Pass, referral, menu, atau layanan meja ya ☕✨
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MEMBER_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  className="text-left px-3 py-2 rounded-xl bg-koji-canvas hover:bg-koji-sage border border-koji-border text-xs font-medium text-koji-forest transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => {
            const isLatestAssistant =
              m.role === 'assistant' && idx === messages.length - 1 && !loading;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-koji-green text-white rounded-br-sm'
                      : 'bg-white border border-koji-border text-koji-ink rounded-bl-sm shadow-xs'
                  }`}
                >
                  {m.text}
                </div>

                {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 max-w-[90%]">
                    {m.sources.map((src) => (
                      <span
                        key={src.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-koji-sage text-koji-forest text-[10px] font-semibold border border-koji-sage-border"
                      >
                        <BookOpen className="w-2.5 h-2.5 shrink-0" />
                        {src.category && src.category !== src.title
                          ? `${src.category} · ${src.title}`
                          : src.title}
                        {src.accessLevel === 'member' && (
                          <span className="text-koji-cta">· Member</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {m.role === 'assistant' && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {m.logId && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={feedbackBusyId === m.logId}
                          onClick={() => handleFeedback(m, 'helpful')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                            m.feedback === 'helpful'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-koji-border text-koji-ink/60 hover:text-emerald-700'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          Membantu
                        </button>
                        <button
                          type="button"
                          disabled={feedbackBusyId === m.logId}
                          onClick={() => handleFeedback(m, 'unhelpful')}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                            m.feedback === 'unhelpful'
                              ? 'bg-red-50 border-red-300 text-red-800'
                              : 'bg-white border-koji-border text-koji-ink/60 hover:text-red-700'
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" />
                          Belum Membantu
                        </button>
                      </div>
                    )}

                    {m.answered === false && (
                      <button
                        type="button"
                        onClick={onSwitchToBarista}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-koji-cta hover:underline"
                      >
                        <Headphones className="w-3 h-3" />
                        Lanjut ke Chat Barista →
                      </button>
                    )}
                  </div>
                )}

                {isLatestAssistant && m.followUps && m.followUps.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                    {m.followUps.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void askQuestion(chip)}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-koji-sage border border-koji-border text-[11px] font-medium text-koji-forest transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex items-start">
            <div
              aria-label="KOJI Assist sedang mengetik"
              className="inline-flex items-center gap-1 rounded-2xl rounded-bl-sm bg-white border border-koji-border px-3.5 py-2.5 shadow-xs"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-koji-green/60 animate-bounce [animation-delay:-0.25s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-koji-green/60 animate-bounce [animation-delay:-0.12s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-koji-green/60 animate-bounce" />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="p-3 bg-white border-t border-koji-border flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanya seputar poin, Habit Pass, menu, atau layanan..."
          maxLength={400}
          disabled={loading}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-koji-canvas border border-koji-border text-xs sm:text-sm text-koji-ink placeholder:text-koji-ink/45 focus:outline-none focus:border-koji-green"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Kirim pertanyaan ke Asisten Bantuan"
          className="w-10 h-10 rounded-full bg-koji-cta hover:bg-koji-cta-hover disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
