import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  Music,
  Send,
  Server,
  Sparkles,
  Wallet,
  Workflow,
} from 'lucide-react';
import { knowledgeService } from '../../services/knowledgeService';

type StackCategory = 'all' | 'automation' | 'ai' | 'finance' | 'ops' | 'media';

interface StackItem {
  repo: string;
  name: string;
  category: Exclude<StackCategory, 'all'>;
  role: string;
  status: 'terintegrasi' | 'siap_webhook' | 'referensi';
  githubUrl: string;
}

const STACK_DIRECTORY: StackItem[] = [
  // Automation & Webhook
  {
    repo: 'n8n-io/n8n',
    name: 'n8n Workflow Automation',
    category: 'automation',
    role: 'Orkestrasi webhook QRIS Gmail/WhatsApp/Telegram ke Google Sheets & akuntansi.',
    status: 'siap_webhook',
    githubUrl: 'https://github.com/n8n-io/n8n',
  },
  {
    repo: 'calcom/cal.com',
    name: 'Cal.com Scheduling',
    category: 'ops',
    role: 'Pola reservasi ruang, slot Coffeetalk & reschedule mandiri member.',
    status: 'referensi',
    githubUrl: 'https://github.com/calcom/cal.com',
  },
  {
    repo: 'outline/outline',
    name: 'Outline Wiki',
    category: 'ops',
    role: 'Pola dokumen SOP & Knowledge Base wiki berjenjang (public/member/internal).',
    status: 'terintegrasi',
    githubUrl: 'https://github.com/outline/outline',
  },
  {
    repo: 'makeplane/plane',
    name: 'Plane Issue Tracker',
    category: 'ops',
    role: 'Pelacakan tugas tim, eskalasi komplain & sprint operasional kafe.',
    status: 'referensi',
    githubUrl: 'https://github.com/makeplane/plane',
  },
  {
    repo: 'gitroomhq/postiz-app',
    name: 'Postiz Social Scheduler',
    category: 'ops',
    role: 'Kalender konten & penjadwalan promo Instagram/WhatsApp Koji Space.',
    status: 'referensi',
    githubUrl: 'https://github.com/gitroomhq/postiz-app',
  },
  {
    repo: 'refinedev/refine',
    name: 'Refine CRUD Architecture',
    category: 'ops',
    role: 'Pola CRUD modular & tabel data padat untuk Back Office.',
    status: 'terintegrasi',
    githubUrl: 'https://github.com/refinedev/refine',
  },
  // AI Agent & RAG
  {
    repo: 'langgenius/dify',
    name: 'Dify LLM Studio',
    category: 'ai',
    role: 'Pola sandbox preview, pengujian prompt & alur agen RAG multi-role.',
    status: 'terintegrasi',
    githubUrl: 'https://github.com/langgenius/dify',
  },
  {
    repo: 'Mintplex-Labs/anything-llm',
    name: 'AnythingLLM Workspace',
    category: 'ai',
    role: 'Pola impor cepat FAQ/dokumen & pembatasan konteks per workspace.',
    status: 'terintegrasi',
    githubUrl: 'https://github.com/Mintplex-Labs/anything-llm',
  },
  {
    repo: 'vercel/ai-chatbot',
    name: 'Vercel AI Chatbot',
    category: 'ai',
    role: 'Pola UX floating chat widget, quick starters & aksi salin/reset.',
    status: 'terintegrasi',
    githubUrl: 'https://github.com/vercel/ai-chatbot',
  },
  {
    repo: 'open-webui/open-webui',
    name: 'Open WebUI',
    category: 'ai',
    role: 'Alternatif antarmuka self-hosted untuk eksperimen model internal tim.',
    status: 'referensi',
    githubUrl: 'https://github.com/open-webui/open-webui',
  },
  // Finance & Subscriptions
  {
    repo: 'we-promise/sure',
    name: 'Sure Personal Finance',
    category: 'finance',
    role: 'Pencatatan arus kas, kategori pengeluaran & integrasi laporan bulanan.',
    status: 'siap_webhook',
    githubUrl: 'https://github.com/we-promise/sure',
  },
  {
    repo: 'ellite/Wallos',
    name: 'Wallos Subscription Tracker',
    category: 'finance',
    role: 'Pelacak langganan VPS, domain, Wi-Fi & pengingat jatuh tempo tagihan.',
    status: 'siap_webhook',
    githubUrl: 'https://github.com/ellite/Wallos',
  },
  {
    repo: 'actualbudget/actual',
    name: 'Actual Budget',
    category: 'finance',
    role: 'Anggaran berbasis amplop (envelope budgeting) untuk biaya operasional kafe.',
    status: 'referensi',
    githubUrl: 'https://github.com/actualbudget/actual',
  },
  {
    repo: 'firefly-iii/firefly-iii',
    name: 'Firefly III',
    category: 'finance',
    role: 'Ledger akuntansi ganda (double-entry) untuk audit transaksi kasir & QRIS.',
    status: 'referensi',
    githubUrl: 'https://github.com/firefly-iii/firefly-iii',
  },
  {
    repo: 'vermaysha/finance',
    name: 'Vermaysha Finance Bot',
    category: 'finance',
    role: 'Inspirasi bot pencatat transaksi harian cepat via teks & struk.',
    status: 'referensi',
    githubUrl: 'https://github.com/vermaysha/finance',
  },
  {
    repo: 'xyusf8/ai-finance-tracker-bot',
    name: 'AI Finance Tracker Bot',
    category: 'finance',
    role: 'Inspirasi ekstraksi mutasi QRIS otomatis via pesan & suara.',
    status: 'referensi',
    githubUrl: 'https://github.com/xyusf8/ai-finance-tracker-bot',
  },
  // Media & Office Utilities
  {
    repo: 'localsend/localsend',
    name: 'LocalSend',
    category: 'media',
    role: 'Transfer aset menu, foto event & file antar perangkat staf tanpa cloud.',
    status: 'referensi',
    githubUrl: 'https://github.com/localsend/localsend',
  },
  {
    repo: 'navidrome/navidrome',
    name: 'Navidrome Music Server',
    category: 'media',
    role: 'Server musik kurasi mandiri untuk mendukung suasana KojiListen™.',
    status: 'referensi',
    githubUrl: 'https://github.com/navidrome/navidrome',
  },
  {
    repo: 'jellyfin/jellyfin',
    name: 'Jellyfin Media Server',
    category: 'media',
    role: 'Pemutaran materi visual event, workshop & dokumentasi komunitas lokal.',
    status: 'referensi',
    githubUrl: 'https://github.com/jellyfin/jellyfin',
  },
  {
    repo: 'MetrolistGroup/Metrolist',
    name: 'Metrolist',
    category: 'media',
    role: 'Klien audio ringan alternatif untuk playlist ruang kafe.',
    status: 'referensi',
    githubUrl: 'https://github.com/MetrolistGroup/Metrolist',
  },
  {
    repo: 'fast4x/RiMusic',
    name: 'RiMusic',
    category: 'media',
    role: 'Pemutar musik Android open-source untuk perangkat tablet bar.',
    status: 'referensi',
    githubUrl: 'https://github.com/fast4x/RiMusic',
  },
  {
    repo: 'DD3Boh/OuterTune',
    name: 'OuterTune',
    category: 'media',
    role: 'Pemutar musik multi-sumber dengan dukungan library lokal & online.',
    status: 'referensi',
    githubUrl: 'https://github.com/DD3Boh/OuterTune',
  },
  {
    repo: 'KRTirtho/spotube',
    name: 'Spotube',
    category: 'media',
    role: 'Klien musik lintas platform hemat sumber daya untuk PC kasir.',
    status: 'referensi',
    githubUrl: 'https://github.com/KRTirtho/spotube',
  },
  {
    repo: 'th-ch/youtube-music',
    name: 'YouTube Music Desktop',
    category: 'media',
    role: 'Aplikasi desktop dengan integrasi plugin audio untuk kontrol musik outlet.',
    status: 'referensi',
    githubUrl: 'https://github.com/th-ch/youtube-music',
  },
];

const CATEGORY_META: Record<StackCategory, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  all: { label: 'Semua Stack', icon: Layers },
  automation: { label: 'Otomasi', icon: Workflow },
  ai: { label: 'AI & RAG', icon: Bot },
  finance: { label: 'Keuangan', icon: Wallet },
  ops: { label: 'Operasional', icon: Server },
  media: { label: 'Media & Utilitas', icon: Music },
};

const DOCKER_COMPOSE_SNIPPET = `services:
  n8n:
    image: docker.n8n.io/n8nio/n8n:latest
    restart: unless-stopped
    ports: ["5678:5678"]
    environment:
      - GENERIC_TIMEZONE=Asia/Jakarta
    volumes:
      - ./n8n_data:/home/node/.n8n

  wallos:
    image: bellamy/wallos:latest
    restart: unless-stopped
    ports: ["8282:80"]
    volumes:
      - ./wallos/db:/var/www/html/db
      - ./wallos/logos:/var/www/html/images/uploads/logos

  sure:
    image: ghcr.io/we-promise/sure:latest
    restart: unless-stopped
    ports: ["3100:3000"]`;

export function EcosystemStackHubTab({
  isManagerOrOwner,
  onToast,
}: {
  isManagerOrOwner: boolean;
  onToast: (msg: string) => void;
}) {
  const [category, setCategory] = useState<StackCategory>('all');
  const [statusLoading, setStatusLoading] = useState(true);
  const [ecoStatus, setEcoStatus] = useState<{
    geminiConfigured: boolean;
    n8nConfigured: boolean;
    ordersCount: number;
    articlesCount: number;
    unansweredCount: number;
  } | null>(null);
  const [pinging, setPinging] = useState(false);
  const [copiedCompose, setCopiedCompose] = useState(false);

  useEffect(() => {
    let active = true;
    knowledgeService
      .getEcosystemStatus()
      .then((s) => {
        if (active) setEcoStatus(s);
      })
      .catch(() => {
        if (active) setEcoStatus(null);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (category === 'all') return STACK_DIRECTORY;
    return STACK_DIRECTORY.filter((item) => item.category === category);
  }, [category]);

  const handleCopyCompose = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_COMPOSE_SNIPPET);
      setCopiedCompose(true);
      onToast('Template Docker Compose disalin.');
      window.setTimeout(() => setCopiedCompose(false), 1800);
    } catch {
      onToast('Gagal menyalin template.');
    }
  };

  const handlePingN8n = async () => {
    if (pinging) return;
    setPinging(true);
    try {
      const res = await knowledgeService.triggerN8nTest('koji.ecosystem.ping');
      onToast(res.message);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim ping n8n.');
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Runtime Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#EA580C]" />
            Mesin AI Server
          </p>
          {statusLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#14261C]/40" />
          ) : (
            <p className="font-display font-bold text-sm text-[#14261C]">
              {ecoStatus?.geminiConfigured ? 'Gemini API Aktif' : 'Mode Lokal Aktif'}
            </p>
          )}
          <p className="text-[11px] text-[#14261C]/55">
            {ecoStatus?.geminiConfigured
              ? 'Structured JSON RAG'
              : 'Fallback lokal otomatis'}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50 flex items-center gap-1">
            <Workflow className="w-3 h-3 text-[#1C6B3A]" />
            Webhook n8n
          </p>
          {statusLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#14261C]/40" />
          ) : (
            <p className="font-display font-bold text-sm text-[#14261C]">
              {ecoStatus?.n8nConfigured ? 'Terhubung' : 'Belum Diatur'}
            </p>
          )}
          <p className="text-[11px] text-[#14261C]/55">
            Via secret server <code className="font-mono text-[10px]">N8N_WEBHOOK_URL</code>
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50 flex items-center gap-1">
            <Activity className="w-3 h-3 text-[#1C6B3A]" />
            Basis Pengetahuan
          </p>
          <p className="font-display font-bold text-sm text-[#14261C] tabular-nums">
            {ecoStatus?.articlesCount ?? '-'} Artikel
          </p>
          <p className="text-[11px] text-[#14261C]/55 tabular-nums">
            {ecoStatus?.unansweredCount ?? 0} belum terjawab
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#1C6B3A]" />
            Order Aktif
          </p>
          <p className="font-display font-bold text-sm text-[#14261C] tabular-nums">
            {ecoStatus?.ordersCount ?? '-'} Transaksi
          </p>
          <p className="text-[11px] text-[#14261C]/55">
            Sumber Orders Analytics
          </p>
        </div>
      </div>

      {/* Category Filters + n8n Ping */}
      <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(Object.keys(CATEGORY_META) as StackCategory[]).map((key) => {
            const meta = CATEGORY_META[key];
            const Icon = meta.icon;
            const active = category === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                    : 'bg-[#F7F6F2] text-[#14261C]/75 border-[#14261C]/10 hover:bg-[#14261C]/8'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {meta.label}
              </button>
            );
          })}
        </div>

        {isManagerOrOwner && (
          <button
            type="button"
            disabled={pinging || !ecoStatus?.n8nConfigured}
            onClick={() => void handlePingN8n()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-45 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
          >
            {pinging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Test Ping n8n
          </button>
        )}
      </div>

      {/* Curated Open-Source Stack Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((item) => {
          const statusStyle =
            item.status === 'terintegrasi'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : item.status === 'siap_webhook'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-slate-100 text-slate-700 border-slate-200';
          const statusLabel =
            item.status === 'terintegrasi'
              ? 'Pola Terintegrasi'
              : item.status === 'siap_webhook'
              ? 'Siap Webhook'
              : 'Referensi Stack';

          return (
            <div
              key={item.repo}
              className="rounded-2xl bg-white border border-[#14261C]/10 p-4 flex flex-col justify-between gap-3 hover:border-[#14261C]/25 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle}`}>
                    {statusLabel}
                  </span>
                  <a
                    href={item.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Buka ${item.repo} di GitHub`}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1C6B3A] hover:underline shrink-0"
                  >
                    GitHub
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div>
                  <h4 className="font-display font-bold text-sm text-[#14261C] leading-snug">
                    {item.name}
                  </h4>
                  <p className="font-mono text-[10px] text-[#14261C]/50 mt-0.5">{item.repo}</p>
                </div>
                <p className="text-xs text-[#14261C]/72 leading-relaxed">{item.role}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Docker Compose Starter Card */}
      <div className="rounded-2xl bg-[#111613] text-[#F7F6F2] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <Server className="w-4 h-4 text-[#F5B700]" />
              Starter Docker Compose (n8n + Wallos + Sure)
            </h3>
            <p className="text-[11px] text-[#F7F6F2]/65 mt-0.5">
              Templat cepat VPS untuk otomasi mutasi QRIS Gmail/WhatsApp, pelacak langganan, dan pencatatan keuangan internal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCompose()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
          >
            {copiedCompose ? <Check className="w-3.5 h-3.5 text-[#F5B700]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCompose ? 'Disalin' : 'Salin YAML'}
          </button>
        </div>
        <pre className="p-3.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono leading-relaxed overflow-x-auto text-emerald-200">
          {DOCKER_COMPOSE_SNIPPET}
        </pre>
      </div>
    </div>
  );
}
