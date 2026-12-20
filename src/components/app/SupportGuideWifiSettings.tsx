import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Coffee,
  Gift,
  Headphones,
  LogOut,
  MapPin,
  MoreHorizontal,
  Paperclip,
  QrCode,
  Search,
  Send,
  Shield,
  Smile,
  Sparkles,
  Star,
  User,
  Wifi,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { setUserNotifMuted } from '../../services/notificationService';
import { knowledgeService, type KnowledgeArticle } from '../../services/knowledgeService';
import { MEMBER_GUIDE_ITEMS } from '../../data/kojiData';
import { BotanicalLeavesAccent, KojiLogoMark, QrCodeMatrix } from '../shared/KojiBrand';
import { PWAInstallButton } from '../shared/PWAInstallPrompt';
import { MemberAssistantPanel } from './MemberAssistantPanel';

export function MemberGuideView() {
  const { navigate, siteConfig } = useKoji();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [guideArticles, setGuideArticles] = useState<KnowledgeArticle[]>([]);
  const [guideQuery, setGuideQuery] = useState('');
  const [guideCategory, setGuideCategory] = useState('all');

  useEffect(() => {
    let active = true;
    knowledgeService
      .getGuideArticles()
      .then((res) => {
        if (active) setGuideArticles(res.articles || []);
      })
      .catch(() => {
        if (active) setGuideArticles([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const guideCategories = useMemo(() => {
    const set = new Set<string>();
    for (const a of guideArticles) {
      if (a.category) set.add(a.category);
    }
    return Array.from(set).sort();
  }, [guideArticles]);

  const filteredGuideArticles = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    return guideArticles.filter((a) => {
      if (guideCategory !== 'all' && a.category !== guideCategory) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [guideArticles, guideQuery, guideCategory]);

  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    'poin-koji': Star,
    'tier-benefit': Award,
    'habit-pass': Gift,
    'qr-kasir': QrCode,
    'layanan-meja': Coffee,
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4 relative overflow-hidden">
      <BotanicalLeavesAccent className="w-40 h-40 absolute -right-8 -top-4 opacity-45 pointer-events-none" />

      {/* Mobile Header */}
      <div className="relative z-10 flex lg:hidden items-center justify-between">
        <div className="flex items-center gap-2">
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            className="w-6 h-6"
          />
          <div className="font-display font-extrabold text-sm leading-[0.95] text-koji-green">
            {siteConfig.branding.brandPrefix.toUpperCase()}
            <span className="block">{siteConfig.branding.brandBold.toUpperCase()}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('my_koji')}
          className="w-10 h-10 rounded-2xl bg-white border border-koji-border flex items-center justify-center text-koji-green shadow-xs"
        >
          <QrCode className="w-4 h-4" />
        </button>
      </div>

      <div className="relative z-10 space-y-1 pt-1">
        <p className="text-[11px] font-bold tracking-wider uppercase text-koji-cta">
          BANTUAN & PANDUAN
        </p>
        <h1 className="font-display font-extrabold text-[26px] sm:text-3xl text-koji-green leading-tight">
          Panduan Member
        </h1>
        <p className="text-xs sm:text-sm text-koji-ink/70 leading-relaxed">
          Cari tahu semua informasi seputar poin, benefit, dan layanan Koji Space.
        </p>
      </div>

      {/* 5 Information Cards */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3">
        {MEMBER_GUIDE_ITEMS.map((item) => {
          const Icon = iconMap[item.id] || Star;
          const isOpen = expandedId === item.id;
          return (
            <div
              key={item.id}
              className="bg-white rounded-[20px] border border-koji-border overflow-hidden shadow-xs"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : item.id)}
                className="w-full p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-koji-green text-white flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-sm text-koji-ink">{item.title}</h2>
                    <p className="text-[11px] sm:text-xs text-koji-ink/65 leading-snug mt-0.5">
                      {item.summary}
                    </p>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronDown className="w-4 h-4 text-koji-green shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-koji-ink/40 shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="px-4 pb-3.5 pt-2 text-xs text-koji-ink/80 border-t border-koji-muted bg-koji-canvas">
                  {item.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Searchable Knowledge Base Guide (public + member) */}
      {guideArticles.length > 0 && (
        <div className="relative z-10 space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-koji-green flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-koji-cta" />
                Artikel Panduan Resmi ({filteredGuideArticles.length})
              </h2>
              <p className="text-[11px] text-koji-ink/60">
                Referensi aktif sesuai hak akses akunmu (Publik & Member).
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-koji-ink/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guideQuery}
                onChange={(e) => setGuideQuery(e.target.value)}
                placeholder="Cari panduan..."
                className="w-full pl-8 pr-3 py-2 rounded-full bg-white border border-koji-border text-xs text-koji-ink focus:outline-none focus:border-koji-green"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setGuideCategory('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                guideCategory === 'all'
                  ? 'bg-koji-green text-white border-koji-green'
                  : 'bg-white text-koji-ink/70 border-koji-border hover:bg-koji-sage'
              }`}
            >
              Semua
            </button>
            {guideCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setGuideCategory(cat)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                  guideCategory === cat
                    ? 'bg-koji-green text-white border-koji-green'
                    : 'bg-white text-koji-ink/70 border-koji-border hover:bg-koji-sage'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredGuideArticles.map((art) => {
              const isOpen = expandedId === art.id;
              return (
                <div
                  key={art.id}
                  className="bg-white rounded-[18px] border border-koji-border overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : art.id)}
                    className="w-full p-3.5 flex items-start justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-koji-sage text-koji-forest text-[10px] font-bold">
                          {art.category}
                        </span>
                        {art.accessLevel === 'member' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            Member
                          </span>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-xs sm:text-sm text-koji-ink leading-snug">
                        {art.title}
                      </h3>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-koji-green shrink-0 mt-1" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-koji-ink/40 shrink-0 mt-1" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 text-xs text-koji-ink/80 leading-relaxed border-t border-koji-muted bg-koji-canvas">
                      {art.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Support CTA Card */}
      <div className="relative z-10 rounded-[20px] bg-koji-sage border border-koji-sage-border p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/80 text-koji-green flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-xs sm:text-sm text-koji-ink">
              Masih ada pertanyaan?
            </p>
            <p className="text-[11px] sm:text-xs text-koji-ink/70 truncate">
              Chat dengan tim Koji Space sekarang!
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('chat')}
          aria-label="Hubungi Koji Support"
          className="w-10 h-10 rounded-full bg-koji-cta text-white flex items-center justify-center shrink-0 shadow-md"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function ChatSupportView() {
  const {
    customer,
    navigate,
    chatMessages,
    sendChatMessage,
    attachedOrderContext,
    fulfillmentMethod,
    selectedTable,
    requestTableService,
    siteConfig,
  } = useKoji();
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<'ai' | 'barista'>('ai');

  const quickReplies = [
    'Tanya Pesanan',
    'Pembayaran',
    'Poin & Voucher',
    'Wi-Fi',
    'Layanan Meja',
  ];

  const popularQuestions = [
    { q: 'Cara mendapatkan poin', route: 'member_guide' as const },
    { q: 'Syarat Habit Pass', route: 'loyalty' as const },
    { q: 'Lokasi Koji Space Malang', route: 'landing' as const },
  ];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendChatMessage(draft);
    setDraft('');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-6 lg:pb-12">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-koji-border">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <h1 className="font-display font-bold text-sm sm:text-base text-koji-ink">
            Chat dengan Koji Space
          </h1>
          <p className="text-[10px] text-koji-success font-semibold">● Online</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('wifi')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
          aria-label="Info WiFi"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Toggle: Asisten AI (Knowledge Base) vs Chat Barista */}
      <div className="pt-3 flex items-center justify-center sm:justify-start">
        <div className="inline-flex p-1 rounded-full bg-white border border-koji-border shadow-xs gap-1">
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
              mode === 'ai'
                ? 'bg-koji-green text-white shadow-xs'
                : 'text-koji-ink/70 hover:text-koji-green'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Asisten Bantuan
          </button>
          <button
            type="button"
            onClick={() => setMode('barista')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
              mode === 'barista'
                ? 'bg-koji-green text-white shadow-xs'
                : 'text-koji-ink/70 hover:text-koji-green'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            Chat Barista
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 items-start">
        {/* Chat Thread Column */}
        {mode === 'ai' ? (
          <div className="lg:col-span-8">
            <MemberAssistantPanel
              memberName={customer?.isGuest ? undefined : customer?.name}
              onSwitchToBarista={() => setMode('barista')}
            />
          </div>
        ) : (
        <div className="lg:col-span-8 flex flex-col min-h-[70vh] lg:min-h-[540px] relative">
          <BotanicalLeavesAccent className="w-36 h-36 absolute right-0 bottom-16 opacity-30 pointer-events-none" />

          {/* Support Agent Row */}
          <div className="pb-3 flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-koji-green flex items-center justify-center shrink-0">
              <KojiLogoMark className="w-6 h-6" />
            </div>
            <div>
              <p className="font-display font-bold text-sm text-koji-ink">Koji Space Support</p>
              <p className="text-[11px] text-koji-ink/65">
                Online · Biasanya membalas dalam 1 menit
                {attachedOrderContext ? ` · ${attachedOrderContext}` : ''}
              </p>
            </div>
          </div>

          {fulfillmentMethod === 'dine_in' && (
            <div className="mb-2 p-2.5 rounded-2xl bg-koji-sage flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold text-koji-green">
                Meja {selectedTable.number}:
              </span>
              <div className="flex gap-1.5">
                {['Panggil Barista', 'Minta Tisu', 'Minta Air'].map((req) => (
                  <button
                    key={req}
                    type="button"
                    onClick={() => requestTableService(req)}
                    className="px-2.5 py-1 rounded-full bg-white text-[10px] font-semibold text-koji-green border border-koji-sage-border"
                  >
                    {req}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-2.5 py-2 relative z-10">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === 'customer' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl p-3 text-xs sm:text-sm space-y-2 ${
                    msg.sender === 'customer'
                      ? 'bg-koji-green text-white rounded-br-sm'
                      : 'bg-white border border-koji-border text-koji-ink rounded-bl-sm shadow-xs'
                  }`}
                >
                  <p className="leading-relaxed">{msg.text}</p>
                  {msg.actionCard && (
                    <button
                      type="button"
                      onClick={() => navigate(msg.actionCard!.targetRoute)}
                      className="w-full p-2.5 rounded-xl bg-koji-canvas border border-koji-border text-left flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-display font-bold text-[11px] text-koji-green">
                          {msg.actionCard.title}
                        </p>
                        <p className="text-[10px] text-koji-ink/65">{msg.actionCard.subtitle}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-koji-green shrink-0" />
                    </button>
                  )}
                  <p
                    className={`text-[9px] text-right ${
                      msg.sender === 'customer' ? 'text-white/65' : 'text-koji-ink/45'
                    }`}
                  >
                    {msg.timestamp}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Replies + Input */}
          <div className="space-y-2.5 pt-2 relative z-10">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {quickReplies.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => sendChatMessage(qr)}
                  className="px-3 py-1.5 rounded-full bg-white border border-koji-border hover:border-koji-green text-[11px] font-medium text-koji-ink whitespace-nowrap shrink-0"
                >
                  {qr}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSend}
              className="bg-white rounded-full border border-koji-border px-3.5 py-1.5 flex items-center gap-2 shadow-xs"
            >
              <Paperclip className="w-4 h-4 text-koji-ink/45 shrink-0" />
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan..."
                className="flex-1 bg-transparent text-xs sm:text-sm focus:outline-none"
              />
              <Smile className="w-4 h-4 text-koji-ink/45 shrink-0" />
              <button
                type="submit"
                className="w-8 h-8 rounded-full bg-koji-green hover:bg-koji-cta text-white flex items-center justify-center shrink-0 transition-colors"
                aria-label="Kirim"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
        )}

        {/* Right Sidebar / Mobile Bottom Cards: WiFi + Pertanyaan Populer */}
        <div className="lg:col-span-4 space-y-3">
          <div className="koji-card p-3.5 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <Wifi className="w-5 h-5 text-koji-green" />
              <p className="font-display font-bold text-xs text-koji-ink">
                {siteConfig.storeInfo.wifiSsid}
              </p>
              <button
                type="button"
                onClick={() => navigate('wifi')}
                className="text-[11px] font-semibold text-koji-cta"
              >
                Lihat QR Wi-Fi →
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('wifi')}
              className="p-1.5 rounded-xl bg-koji-canvas border border-koji-border shrink-0"
            >
              <QrCodeMatrix value={`WIFI:T:WPA;S:${siteConfig.storeInfo.wifiSsid};;`} size={64} />
            </button>
          </div>

          <div className="koji-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-display font-bold text-xs text-koji-ink">Pertanyaan Populer</p>
              <button
                type="button"
                onClick={() => navigate('member_guide')}
                className="text-[11px] font-semibold text-koji-green"
              >
                Lihat Semua →
              </button>
            </div>
            <div className="divide-y divide-koji-muted">
              {popularQuestions.map((pq) => (
                <button
                  key={pq.q}
                  type="button"
                  onClick={() => navigate(pq.route)}
                  className="w-full py-2 flex items-center justify-between text-xs text-koji-ink/80 text-left"
                >
                  <span>{pq.q}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-koji-ink/40" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WifiView() {
  const { customer, navigate, logout, siteConfig } = useKoji();
  const isGuestRestricted = customer.isGuest || !customer.isAuthenticated;
  const wifiPayload = `WIFI:T:WPA;S:${siteConfig.storeInfo.wifiSsid};;`;

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 pt-4 lg:pt-8 pb-24 lg:pb-12 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display font-bold text-base sm:text-xl text-koji-ink">
          QR Wi-Fi {siteConfig.storeInfo.name}
        </h1>
      </div>

      <div className="koji-card relative overflow-hidden p-5 sm:p-7 text-center space-y-4">
        <BotanicalLeavesAccent className="w-28 h-28 absolute -right-6 -top-6 opacity-35 pointer-events-none" />
        <div className="relative z-10 w-12 h-12 rounded-2xl bg-koji-sage text-koji-green flex items-center justify-center mx-auto">
          <Wifi className="w-6 h-6" />
        </div>
        <div className="relative z-10">
          <p className="text-[11px] sm:text-xs text-koji-ink/60">Nama Jaringan</p>
          <h2 className="font-display font-extrabold text-lg sm:text-xl text-koji-green">
            {siteConfig.storeInfo.wifiSsid}
          </h2>
        </div>
        <div className="relative z-10 p-3 rounded-2xl bg-koji-canvas border border-koji-border inline-block mx-auto">
          <QrCodeMatrix value={wifiPayload} size={172} />
        </div>
        <div className="relative z-10 text-left text-xs sm:text-sm text-koji-ink/75 bg-koji-canvas p-3.5 rounded-2xl space-y-1">
          <p className="font-bold text-koji-green">Cara Terhubung:</p>
          <p>1. Pindai QR Wi-Fi menggunakan kamera ponsel Anda.</p>
          {isGuestRestricted ? (
            <p>2. Tanyakan petugas bar di lokasi jika memerlukan bantuan koneksi jaringan.</p>
          ) : (
            <p>2. Hubungi barista via Chat Support jika butuh bantuan akses meja.</p>
          )}
        </div>
        {isGuestRestricted ? (
          <button
            type="button"
            onClick={() => logout()}
            className="relative z-10 w-full py-3 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs sm:text-sm font-bold transition-colors"
          >
            Masuk / Daftar My Koji
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('chat')}
            className="relative z-10 w-full py-3 rounded-full bg-koji-green text-white text-xs sm:text-sm font-bold"
          >
            Hubungi Support Wi-Fi
          </button>
        )}
      </div>
    </div>
  );
}

export function SettingsView() {
  const { customer, updateCustomer, addresses, navigate, logout, showToast } = useKoji();
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [email, setEmail] = useState(customer.email);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCustomer({ name, phone, email });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('my_koji')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display font-bold text-base sm:text-2xl text-koji-ink">
          Pengaturan Akun
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <form onSubmit={handleSave} className="koji-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-koji-green">
            <User className="w-4 h-4" />
            <h2 className="font-display font-bold text-sm">Profil Pelanggan</h2>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama Lengkap"
            className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Nomor HP"
            className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-koji-green text-white text-xs sm:text-sm font-bold"
          >
            Simpan Perubahan
          </button>
        </form>

        <div className="space-y-4">
          <div className="koji-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-koji-green">
              <Shield className="w-4 h-4" />
              <h2 className="font-display font-bold text-sm">Keamanan & Preferensi</h2>
            </div>
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <Bell className="w-4 h-4 text-koji-green" />
                Notifikasi Pesanan
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !customer.notificationsEnabled;
                  setUserNotifMuted('member', !next);
                  updateCustomer({ notificationsEnabled: next });
                }}
                className={`px-3 py-1 rounded-full font-semibold text-xs ${
                  customer.notificationsEnabled
                    ? 'bg-koji-green text-white'
                    : 'bg-koji-muted text-koji-ink/60'
                }`}
              >
                {customer.notificationsEnabled ? 'Aktif' : 'Off'}
              </button>
            </div>
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span>Bahasa Aplikasi</span>
              <button
                type="button"
                onClick={() => updateCustomer({ language: customer.language === 'ID' ? 'EN' : 'ID' })}
                className="px-3 py-1 rounded-full bg-koji-canvas border border-koji-border-strong font-semibold text-xs"
              >
                {customer.language}
              </button>
            </div>
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span>Ubah Kata Sandi</span>
              <button
                type="button"
                onClick={() => showToast('OTP ubah kata sandi dikirim ke nomor Anda')}
                className="font-semibold text-koji-cta"
              >
                Kirim OTP
              </button>
            </div>
          </div>

          <PWAInstallButton variant="card" showFallbackHint />

          <div className="koji-card p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-koji-green inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                Buku Alamat
              </span>
              <button
                type="button"
                onClick={() => navigate('shipping')}
                className="text-xs font-semibold text-koji-cta"
              >
                + Tambah
              </button>
            </div>
            {addresses.map((a) => (
              <div key={a.id} className="p-2.5 rounded-xl bg-koji-canvas text-xs">
                <p className="font-bold text-koji-green">{a.label}</p>
                <p className="text-koji-ink/75">{a.street}</p>
              </div>
            ))}
          </div>

          {!confirmLogout ? (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="w-full py-3 rounded-full bg-white border border-koji-border text-koji-cta text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          ) : (
            <div className="koji-card p-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold">Yakin ingin keluar?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLogout(false)}
                  className="px-3 py-1.5 rounded-full bg-koji-canvas text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3.5 py-1.5 rounded-full bg-koji-cta text-white text-xs font-bold"
                >
                  Ya, Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
