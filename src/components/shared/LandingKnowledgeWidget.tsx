import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowUp,
  Award,
  BookOpen,
  CalendarClock,
  Check,
  Coffee,
  Copy,
  FileText,
  LifeBuoy,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  PackageCheck,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  Wifi,
  X,
} from 'lucide-react';
import {
  knowledgeService,
  type KnowledgeArea,
  type KnowledgeFeedback,
  type KnowledgeOrderStatusCard,
  type KnowledgeSourceRef,
} from '../../services/knowledgeService';
import { KojiLogoMark } from './KojiBrand';

interface WidgetMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answered?: boolean;
  sources?: KnowledgeSourceRef[];
  followUps?: string[];
  orderStatus?: KnowledgeOrderStatusCard | null;
  logId?: string;
  feedback?: KnowledgeFeedback;
  error?: boolean;
}

interface BentoStarter {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PUBLIC_BENTO_STARTERS: BentoStarter[] = [
  {
    id: 'space',
    title: 'Ruang & Layanan',
    subtitle: 'Lokasi, jam buka, Wi-Fi & area kerja nyaman',
    prompt: 'Di mana lokasi, jam buka, Wi-Fi & fasilitas KOJI SPACE?',
    icon: MapPin,
  },
  {
    id: 'menu',
    title: 'Harga & Paket',
    subtitle: 'Menu signature, add-on & paket hemat',
    prompt: 'Apa saja menu signature, harga & paket hemat?',
    icon: Coffee,
  },
  {
    id: 'booking',
    title: 'Cara Booking & Daftar',
    subtitle: 'Dine In QR, Delivery & daftar My Koji gratis',
    prompt: 'Bagaimana cara order, booking & daftar My Koji?',
    icon: CalendarClock,
  },
  {
    id: 'faq',
    title: 'FAQ & Invoice',
    subtitle: 'Pembayaran QRIS, kustom es/gula & kode pesanan',
    prompt: 'Metode pembayaran QRIS, oat milk & less sugar bagaimana?',
    icon: FileText,
  },
];

const MEMBER_BENTO_STARTERS: BentoStarter[] = [
  {
    id: 'tier',
    title: 'Poin & Benefit Tier',
    subtitle: 'Cek diskon Seed, Brew, Roast hingga Reserve',
    prompt: 'Berapa diskon & benefit tiap tier member?',
    icon: Award,
  },
  {
    id: 'habit',
    title: 'Habit Pass & Circle',
    subtitle: 'Jadwal Kopag, Daylight, After Dark & stamp',
    prompt: 'Bagaimana cara kerja Habit Pass & Full Circle?',
    icon: Ticket,
  },
  {
    id: 'reschedule',
    title: 'Reschedule & SLA',
    subtitle: 'Ubah jadwal reservasi & waktu respons prioritas',
    prompt: 'Bagaimana SOP reschedule booking & SLA bantuan member?',
    icon: CalendarClock,
  },
  {
    id: 'wifi',
    title: 'Fasilitas & Wi-Fi',
    subtitle: 'Akses ruang Indoor AC, Outdoor & layanan meja',
    prompt: 'Apa saja fasilitas, Wi-Fi & layanan meja member?',
    icon: Wifi,
  },
];

/** Safe inline markdown renderer (bold, inline code, bullet lists) with zero raw HTML injection. */
function renderInlineTokens(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[#111613]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="px-1.5 py-0.5 rounded-md bg-[#1C6B3A]/8 border border-[#1C6B3A]/15 font-mono text-[10.5px] text-[#1C4B2C]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${i}`}>{part}</React.Fragment>;
  });
}

function FormattedAnswer({ text }: { text: string }) {
  const lines = String(text || '').split('\n');
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (idx: number) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${idx}`} className="space-y-1 my-1 pl-0.5">
        {bullets.map((b, bi) => (
          <li key={`li-${idx}-${bi}`} className="flex items-start gap-2">
            <span className="mt-[7px] w-1 h-1 rounded-full bg-[#1C6B3A] shrink-0" />
            <span className="flex-1">{renderInlineTokens(b, `li-${idx}-${bi}`)}</span>
          </li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      flushBullets(idx);
      return;
    }
    if (/^[•\-*]\s+/.test(trimmed)) {
      bullets.push(trimmed.replace(/^[•\-*]\s+/, ''));
    } else {
      flushBullets(idx);
      blocks.push(
        <p key={`p-${idx}`} className={idx > 0 ? 'mt-1.5' : ''}>
          {renderInlineTokens(trimmed, `p-${idx}`)}
        </p>
      );
    }
  });
  flushBullets(lines.length);

  return <div className="text-[12.5px] leading-[1.58] text-[#1E2520]">{blocks}</div>;
}

export function LandingKnowledgeWidget({
  csPhone,
  area = 'landing',
  isMember = false,
  customLogoUrl,
  hasBottomNav = false,
  onContactTeam,
}: {
  csPhone?: string;
  area?: KnowledgeArea;
  isMember?: boolean;
  customLogoUrl?: string;
  hasBottomNav?: boolean;
  onContactTeam?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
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
    if (open) {
      endRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
      const t = window.setTimeout(() => inputRef.current?.focus(), 220);
      return () => window.clearTimeout(t);
    }
  }, [messages, open, loading, prefersReduced]);

  const waitRemaining = async (startedAt: number, targetMs: number) => {
    if (prefersReduced) return;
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

  const askQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const lastAssistantWithSources = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.sources && m.sources.length > 0);
    const lastSourceIds = lastAssistantWithSources?.sources?.map((s) => s.id);
    const turnIndex = messages.filter((m) => m.role === 'user').length;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: q },
    ]);
    setInput('');
    setLoading(true);
    const startedAt = Date.now();

    try {
      const res = await knowledgeService.ask(q, area, { lastSourceIds, turnIndex });
      const targetDelay = typeof res.typingDelayMs === 'number' ? res.typingDelayMs : 820;
      await waitRemaining(startedAt, targetDelay);
      if (!mountedRef.current) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          answered: res.answered,
          sources: res.sources,
          followUps: res.followUps,
          orderStatus: res.orderStatus || null,
          logId: res.logId,
          feedback: null,
        },
      ]);
    } catch (err) {
      await waitRemaining(startedAt, 500);
      if (!mountedRef.current) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Maaf, terjadi kendala saat menyiapkan jawaban. Coba lagi sebentar ya.',
          answered: false,
          error: true,
        },
      ]);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleCopy = async (msg: WidgetMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === msg.id ? null : cur));
      }, 1600);
    } catch {
      // ignore clipboard errors gracefully
    }
  };

  const handleFeedback = async (msg: WidgetMessage, value: 'helpful' | 'unhelpful') => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: value } : m))
    );
    if (isMember && msg.logId) {
      try {
        await knowledgeService.submitFeedback(msg.logId, value);
      } catch {
        // non-blocking for preview/guest sessions
      }
    }
  };

  const handleReset = () => {
    setMessages([]);
    setInput('');
  };

  const cleanWa = (csPhone || '6281234567890').replace(/\D/g, '');
  const waHref = `https://wa.me/${cleanWa.startsWith('0') ? `62${cleanWa.slice(1)}` : cleanWa}`;
  const starters = isMember ? MEMBER_BENTO_STARTERS : PUBLIC_BENTO_STARTERS;
  const hasMessages = messages.length > 0;
  const lastMsgId = messages[messages.length - 1]?.id;

  const panelTransition = prefersReduced
    ? { duration: 0 }
    : { duration: 0.24, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <>
      {/* CLOSED LAUNCHER: Frosted Glass Capsule (h-[52px]) */}
      <AnimatePresence>
        {!open && (
          <motion.button
            key="koji-launcher"
            type="button"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 6 }}
            transition={panelTransition}
            onClick={() => setOpen(true)}
            aria-label="Buka Koji Assist"
            style={{
              bottom: hasBottomNav
                ? 'calc(4.65rem + env(safe-area-inset-bottom, 0px))'
                : 'max(12px, env(safe-area-inset-bottom, 0px))',
            }}
            className="fixed right-3 sm:right-5 lg:!bottom-5 z-40 h-[48px] sm:h-[52px] pl-1.5 pr-3.5 sm:pr-4 rounded-full bg-white/88 hover:bg-white/95 backdrop-blur-2xl border border-white/80 ring-1 ring-[#111613]/8 shadow-[0_14px_40px_rgba(17,22,19,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 flex items-center gap-2 sm:gap-2.5 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1C6B3A]/45"
          >
            <span className="h-9 w-9 rounded-full bg-white shadow-[0_3px_12px_rgba(17,22,19,0.10),inset_0_1px_0_rgba(255,255,255,1)] border border-[#1C4B2C]/12 flex items-center justify-center shrink-0">
              <KojiLogoMark
                className="w-5 h-5"
                variant="tri-color"
                customLogoUrl={customLogoUrl}
              />
            </span>
            <span className="flex flex-col items-start text-left leading-none">
              <span className="font-display font-extrabold text-[13px] text-[#111613] tracking-tight whitespace-nowrap">
                Koji Assist
              </span>
              <span className="font-mono text-[10px] font-semibold text-[#1C6B3A] leading-none mt-1 whitespace-nowrap">
                Tanya AI
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* OPENED PANEL: iOS Liquid-Glass & Editorial Pearl */}
      <AnimatePresence>
        {open && (
          <>
            {/* Soft dimmed backdrop */}
            <motion.div
              key="koji-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-[#0F1812]/28 backdrop-blur-[3px] sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
            />

            <motion.div
              key="koji-panel"
              role="dialog"
              aria-label="Koji Assist — Asisten Knowledge Base"
              initial={prefersReduced ? false : { opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.97 }}
              transition={panelTransition}
              className={`fixed z-50 inset-x-0 bottom-0 h-[86svh] rounded-t-[30px] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:h-[620px] sm:max-h-[86vh] sm:rounded-[28px] bg-white/92 backdrop-blur-3xl border border-white/85 ring-1 ring-[#111613]/10 shadow-[0_28px_80px_rgba(17,22,19,0.22),inset_0_1px_0_rgba(255,255,255,0.96)] flex flex-col overflow-hidden transition-[width] duration-200 ${
                expanded ? 'sm:w-[500px]' : 'sm:w-[410px]'
              }`}
            >
              {/* Ambient Aurora Wash behind Header */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -left-10 w-52 h-52 rounded-full bg-[#1C6B3A]/12 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 right-0 w-44 h-44 rounded-full bg-[#F5B700]/14 blur-3xl"
              />

              {/* Mobile Grab Handle */}
              <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0 relative z-10">
                <span className="w-9 h-1 rounded-full bg-[#111613]/18" />
              </div>

              {/* Pearl Header */}
              <header className="relative z-10 px-4 py-3 border-b border-[#111613]/8 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-2xl bg-white border border-[#111613]/8 shadow-[0_4px_14px_rgba(17,22,19,0.08)] flex items-center justify-center shrink-0">
                    <KojiLogoMark
                      className="w-5 h-5"
                      variant="tri-color"
                      customLogoUrl={customLogoUrl}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display font-extrabold text-[14px] text-[#111613] leading-none truncate">
                        Koji Assist
                      </h2>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#1C6B3A]/10 text-[#1C6B3A] font-mono text-[9px] font-bold tracking-wider leading-none shrink-0">
                        AI
                      </span>
                    </div>
                    <p className="text-[11px] text-[#111613]/58 leading-tight mt-1 truncate">
                      {isMember
                        ? 'Asisten Member · Publik + Member'
                        : 'Asisten Knowledge Base Publik'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {hasMessages && (
                    <button
                      type="button"
                      onClick={handleReset}
                      title="Percakapan Baru"
                      aria-label="Percakapan baru"
                      className="h-8 w-8 rounded-full bg-white/80 hover:bg-[#111613]/8 border border-[#111613]/8 text-[#111613]/75 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpanded((e) => !e)}
                    title={expanded ? 'Ringkas panel' : 'Perlebar panel'}
                    aria-label={expanded ? 'Ringkas panel' : 'Perlebar panel'}
                    className="hidden sm:flex h-8 w-8 rounded-full bg-white/80 hover:bg-[#111613]/8 border border-[#111613]/8 text-[#111613]/75 items-center justify-center transition-colors cursor-pointer"
                  >
                    {expanded ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup Koji Assist"
                    className="h-8 w-8 rounded-full bg-white/80 hover:bg-[#111613]/10 border border-[#111613]/8 text-[#111613]/80 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Scrollable Body */}
              <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-4">
                {!hasMessages ? (
                  /* EMPTY STATE: Welcome Emblem + 2x2 Bento Quick Starters */
                  <div className="h-full flex flex-col justify-between gap-5">
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-3 pt-2">
                      <div className="h-16 w-16 rounded-[22px] bg-white border border-[#111613]/8 shadow-[0_12px_30px_rgba(17,22,19,0.10),inset_0_1px_0_rgba(255,255,255,1)] flex items-center justify-center mb-4">
                        <KojiLogoMark
                          className="w-8 h-8"
                          variant="tri-color"
                          customLogoUrl={customLogoUrl}
                        />
                      </div>
                      <h3 className="font-display font-extrabold text-[19px] text-[#111613] leading-snug tracking-tight">
                        Ada yang bisa Koji Assist bantu?
                      </h3>
                      <p className="text-[12px] text-[#111613]/60 leading-relaxed mt-1.5 max-w-[290px]">
                        Dijawab langsung dari Knowledge Base resmi KOJI SPACE. Kamu juga bisa cek status pesanan dengan kode seperti{' '}
                        <code className="px-1 py-0.5 rounded bg-[#111613]/6 font-mono text-[10.5px] text-[#111613]/80">
                          KJ-1024
                        </code>
                        .
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pb-1">
                      {starters.map((card) => {
                        const Icon = card.icon;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => void askQuestion(card.prompt)}
                            className="group rounded-2xl border border-[#111613]/8 bg-white/90 hover:bg-white hover:border-[#1C6B3A]/30 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(17,22,19,0.08)] p-3.5 text-left transition-all duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1C6B3A]/40"
                          >
                            <div className="h-8 w-8 rounded-xl bg-[#1C6B3A]/10 text-[#1C6B3A] group-hover:bg-[#1C6B3A] group-hover:text-white flex items-center justify-center transition-colors duration-200 mb-2.5">
                              <Icon className="w-4 h-4" />
                            </div>
                            <p className="font-display font-bold text-xs text-[#111613] leading-snug">
                              {card.title}
                            </p>
                            <p className="text-[11px] text-[#111613]/58 leading-snug mt-1 line-clamp-2">
                              {card.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* CHAT MESSAGES */
                  <div className="space-y-4">
                    {messages.map((m) => {
                      const isLatestAssistant =
                        m.role === 'assistant' && m.id === lastMsgId && !loading;

                      if (m.role === 'user') {
                        return (
                          <div key={m.id} className="flex justify-end">
                            <div className="max-w-[85%] rounded-[20px] rounded-br-[6px] bg-[#111613] text-white px-4 py-2.5 text-[12.5px] leading-relaxed shadow-[0_6px_18px_rgba(17,22,19,0.14)]">
                              {m.text}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={m.id} className="flex items-start gap-2.5">
                          <div className="h-7 w-7 rounded-xl bg-white border border-[#111613]/8 shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                            <KojiLogoMark
                              className="w-3.5 h-3.5"
                              variant="tri-color"
                              customLogoUrl={customLogoUrl}
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div
                              className={`rounded-[20px] rounded-tl-[6px] px-3.5 py-3 border shadow-[0_2px_10px_rgba(17,22,19,0.04)] ${
                                m.error
                                  ? 'bg-red-50/90 border-red-200 text-red-800'
                                  : 'bg-white border-[#111613]/8'
                              }`}
                            >
                              <FormattedAnswer text={m.text} />

                              {/* Structured Order/Booking Status Card */}
                              {m.orderStatus && (
                                <div className="mt-2.5 rounded-xl bg-[#F7F7F4] border border-[#111613]/10 p-3 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#111613]">
                                      <PackageCheck className="w-3.5 h-3.5 text-[#1C6B3A]" />
                                      {m.orderStatus.orderNumber}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-[#1C6B3A]/12 text-[#1C6B3A] text-[10px] font-bold">
                                      {m.orderStatus.statusLabel}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#111613]/65">
                                    <span>Mode: {m.orderStatus.serviceMode}</span>
                                    {m.orderStatus.tableNumber && (
                                      <span>Meja: {m.orderStatus.tableNumber}</span>
                                    )}
                                    {typeof m.orderStatus.itemCount === 'number' && (
                                      <span>{m.orderStatus.itemCount} item</span>
                                    )}
                                    {typeof m.orderStatus.total === 'number' && (
                                      <span className="font-mono font-semibold text-[#111613]">
                                        Rp {m.orderStatus.total.toLocaleString('id-ID')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Unanswered CS Fallback Actions */}
                              {m.answered === false && !m.error && (
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1C6B3A] hover:bg-[#15522D] text-white text-[11px] font-semibold transition-colors"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    WhatsApp CS
                                  </a>
                                  {onContactTeam ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpen(false);
                                        onContactTeam();
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F7F4] hover:bg-[#EBEBE6] border border-[#111613]/10 text-[#111613] text-[11px] font-semibold transition-colors cursor-pointer"
                                    >
                                      <LifeBuoy className="w-3.5 h-3.5" />
                                      Kirim Formulir
                                    </button>
                                  ) : (
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F7F4] hover:bg-[#EBEBE6] border border-[#111613]/10 text-[#111613] text-[11px] font-semibold transition-colors"
                                    >
                                      <LifeBuoy className="w-3.5 h-3.5" />
                                      Kirim Formulir
                                    </a>
                                  )}
                                </div>
                              )}

                              {/* Knowledge Base Sources block inside bubble */}
                              {m.sources && m.sources.length > 0 && (
                                <div className="mt-2.5 pt-2 border-t border-[#111613]/8 space-y-1">
                                  {m.sources.map((src) => (
                                    <div
                                      key={src.id}
                                      className="flex items-start gap-1.5 text-[10.5px] text-[#111613]/60 leading-snug"
                                    >
                                      <BookOpen className="w-3 h-3 text-[#1C6B3A] mt-[2px] shrink-0" />
                                      <span>
                                        <span className="font-semibold text-[#111613]/80">
                                          {src.title}
                                        </span>
                                        {src.category && src.category !== src.title
                                          ? ` · ${src.category}`
                                          : ''}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Bottom Action Bar: Feedback (left) + Copy (right) */}
                            {!m.error && (
                              <div className="mt-1.5 px-1 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleFeedback(m, 'helpful')}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors cursor-pointer ${
                                      m.feedback === 'helpful'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'text-[#111613]/48 hover:text-[#1C6B3A] hover:bg-[#111613]/4'
                                    }`}
                                  >
                                    <ThumbsUp className="w-2.5 h-2.5" />
                                    Membantu
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleFeedback(m, 'unhelpful')}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors cursor-pointer ${
                                      m.feedback === 'unhelpful'
                                        ? 'bg-red-50 text-red-700'
                                        : 'text-[#111613]/48 hover:text-red-700 hover:bg-[#111613]/4'
                                    }`}
                                  >
                                    <ThumbsDown className="w-2.5 h-2.5" />
                                    Belum
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void handleCopy(m)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium text-[#111613]/48 hover:text-[#111613] hover:bg-[#111613]/4 transition-colors cursor-pointer"
                                >
                                  {copiedId === m.id ? (
                                    <>
                                      <Check className="w-2.5 h-2.5 text-[#1C6B3A]" />
                                      <span className="text-[#1C6B3A]">Disalin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-2.5 h-2.5" />
                                      Salin
                                    </>
                                  )}
                                </button>
                              </div>
                            )}

                            {/* Contextual Follow-Up Chips (latest assistant turn only) */}
                            {isLatestAssistant && m.followUps && m.followUps.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {m.followUps.map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => void askQuestion(chip)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-[#1C6B3A]/8 border border-[#111613]/10 hover:border-[#1C6B3A]/30 text-[10.5px] font-medium text-[#111613]/80 transition-colors cursor-pointer"
                                  >
                                    <Sparkles className="w-2.5 h-2.5 text-[#1C6B3A]" />
                                    {chip}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Typing Indicator */}
                    {loading && (
                      <div className="flex items-start gap-2.5">
                        <div className="h-7 w-7 rounded-xl bg-white border border-[#111613]/8 shadow-xs flex items-center justify-center shrink-0">
                          <KojiLogoMark
                            className="w-3.5 h-3.5"
                            variant="tri-color"
                            customLogoUrl={customLogoUrl}
                          />
                        </div>
                        <div className="inline-flex items-center gap-2 rounded-[20px] rounded-tl-[6px] bg-white border border-[#111613]/8 px-3.5 py-2.5 shadow-[0_2px_10px_rgba(17,22,19,0.04)]">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1C6B3A]/65 animate-bounce [animation-delay:-0.25s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1C6B3A]/65 animate-bounce [animation-delay:-0.12s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1C6B3A]/65 animate-bounce" />
                          </span>
                          <span className="text-[11px] text-[#111613]/55">
                            Menyiapkan jawaban...
                          </span>
                        </div>
                      </div>
                    )}
                    <div ref={endRef} />
                  </div>
                )}
              </div>

              {/* Composer Pill + Minimal Footer */}
              <div
                style={{ paddingBottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
                className="relative z-10 px-3.5 pt-2.5 border-t border-[#111613]/8 bg-white/75 shrink-0"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askQuestion(input);
                  }}
                  className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full border border-[#111613]/10 bg-[#F7F7F4] focus-within:bg-white focus-within:border-[#1C6B3A]/55 focus-within:ring-2 focus-within:ring-[#1C6B3A]/10 transition-all"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Tulis pertanyaan atau kode pesanan..."
                    maxLength={400}
                    disabled={loading}
                    className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[#111613] placeholder:text-[#111613]/42 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Kirim pertanyaan"
                    className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:cursor-not-allowed ${
                      input.trim() && !loading
                        ? 'bg-gradient-to-br from-[#1C6B3A] to-[#134B29] text-white shadow-[0_6px_16px_rgba(28,107,58,0.28)] hover:brightness-110 active:scale-95'
                        : 'bg-[#111613]/10 text-[#111613]/35'
                    }`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-2 px-1 flex items-center justify-between text-[10px] text-[#111613]/45">
                  <span className="font-mono tracking-wide">KOJI SPACE · AI Agent</span>
                  {onContactTeam ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onContactTeam();
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[#111613]/62 hover:text-[#1C6B3A] transition-colors cursor-pointer"
                    >
                      <LifeBuoy className="w-3 h-3" />
                      Hubungi tim
                    </button>
                  ) : (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#111613]/62 hover:text-[#1C6B3A] transition-colors"
                    >
                      <LifeBuoy className="w-3 h-3" />
                      Hubungi tim
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
