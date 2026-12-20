import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Edit3,
  FileUp,
  FlaskConical,
  Layers,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type { StaffRole } from '../../data/kojiOpsData';
import {
  knowledgeService,
  type KnowledgeAccessLevel,
  type KnowledgeArticle,
  type KnowledgeLogsStats,
  type KnowledgeQaLog,
  type KnowledgeSourceRef,
  type KnowledgeStatus,
} from '../../services/knowledgeService';
import { EcosystemStackHubTab } from './EcosystemStackHubTab';

type SubTab = 'articles' | 'logs' | 'sandbox' | 'ecosystem';
type LogFilter = 'all' | 'attention' | 'unanswered' | 'negative';

interface KnowledgeBaseTabProps {
  effectiveRole: StaffRole;
  staffEmail: string;
  onToast: (msg: string) => void;
}

const ACCESS_META: Record<KnowledgeAccessLevel, { label: string; badgeClass: string; desc: string }> = {
  public: {
    label: 'Publik',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    desc: 'Pengunjung Landing Page, Member, & Back Office',
  },
  member: {
    label: 'Member',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'Portal Member & Back Office',
  },
  internal: {
    label: 'Internal',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    desc: 'Khusus Admin & Staf Back Office',
  },
};

const DEFAULT_CATEGORIES = [
  'Informasi Umum',
  'Produk & Harga',
  'Layanan',
  'Fasilitas',
  'Membership',
  'Loyalty & Reward',
  'Layanan Member',
  'SOP Internal',
  'Kebijakan Internal',
  'FAQ Impor',
];

function formatShortTime(ts: number): string {
  if (!ts) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '-';
  }
}

export function KnowledgeBaseTab({ effectiveRole, onToast }: KnowledgeBaseTabProps) {
  const isManagerOrOwner = effectiveRole === 'owner' || effectiveRole === 'manager';

  const [subTab, setSubTab] = useState<SubTab>('articles');

  // Articles state
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [loadingArticles, setLoadingArticles] = useState(true);
  const [articleError, setArticleError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterAccess, setFilterAccess] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<KnowledgeArticle | null>(null);
  const [resolvingLogId, setResolvingLogId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Informasi Umum');
  const [formContent, setFormContent] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formAccess, setFormAccess] = useState<KnowledgeAccessLevel>('public');
  const [formStatus, setFormStatus] = useState<KnowledgeStatus>('active');
  const [savingArticle, setSavingArticle] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Bulk import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importCategory, setImportCategory] = useState('FAQ Impor');
  const [importAccess, setImportAccess] = useState<KnowledgeAccessLevel>('public');
  const [importStatus, setImportStatus] = useState<KnowledgeStatus>('active');
  const [importing, setImporting] = useState(false);

  // Logs & analytics state
  const [logs, setLogs] = useState<KnowledgeQaLog[]>([]);
  const [stats, setStats] = useState<KnowledgeLogsStats>({
    total: 0,
    answered: 0,
    unanswered: 0,
    helpful: 0,
    unhelpful: 0,
  });
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  // Sandbox state
  const [sandboxScope, setSandboxScope] = useState<KnowledgeAccessLevel>('public');
  const [sandboxQuestion, setSandboxQuestion] = useState('');
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<{
    question: string;
    answer: string;
    answered: boolean;
    sources: KnowledgeSourceRef[];
    simulatedScope: KnowledgeAccessLevel;
  } | null>(null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);

  const loadArticles = useCallback(async () => {
    setLoadingArticles(true);
    setArticleError(null);
    try {
      const list = await knowledgeService.listArticles({
        q: searchQuery.trim() || undefined,
        category: filterCategory,
        accessLevel: filterAccess,
        status: filterStatus,
      });
      setArticles(list);
    } catch (err) {
      setArticleError(err instanceof Error ? err.message : 'Gagal memuat Knowledge Base.');
    } finally {
      setLoadingArticles(false);
    }
  }, [searchQuery, filterCategory, filterAccess, filterStatus]);

  const loadLogs = useCallback(async () => {
    if (!isManagerOrOwner) return;
    setLoadingLogs(true);
    setLogsError(null);
    try {
      const data = await knowledgeService.listLogs(logFilter);
      setLogs(data.logs);
      setStats(data.stats);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : 'Gagal memuat log tanya jawab.');
    } finally {
      setLoadingLogs(false);
    }
  }, [isManagerOrOwner, logFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadArticles();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadArticles]);

  useEffect(() => {
    if (subTab === 'logs' && isManagerOrOwner) {
      void loadLogs();
    }
  }, [subTab, isManagerOrOwner, loadLogs]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const a of articles) {
      if (a.category) set.add(a.category);
    }
    return Array.from(set).sort();
  }, [articles]);

  const openCreateModal = (prefill?: {
    title?: string;
    content?: string;
    accessLevel?: KnowledgeAccessLevel;
    logId?: string;
  }) => {
    setEditingArticle(null);
    setResolvingLogId(prefill?.logId || null);
    setFormTitle(prefill?.title || '');
    setFormCategory('Informasi Umum');
    setFormContent(prefill?.content || '');
    setFormTags('');
    setFormAccess(prefill?.accessLevel || 'public');
    setFormStatus('active');
    setEditorOpen(true);
  };

  const openEditModal = (article: KnowledgeArticle) => {
    setEditingArticle(article);
    setResolvingLogId(null);
    setFormTitle(article.title);
    setFormCategory(article.category);
    setFormContent(article.content);
    setFormTags(article.tags.join(', '));
    setFormAccess(article.accessLevel);
    setFormStatus(article.status);
    setEditorOpen(true);
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) {
      onToast('Judul dan isi artikel wajib diisi.');
      return;
    }
    setSavingArticle(true);
    try {
      const tags = formTags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      if (editingArticle) {
        await knowledgeService.updateArticle(editingArticle.id, {
          title: formTitle.trim(),
          category: formCategory.trim() || 'Umum',
          content: formContent.trim(),
          tags,
          accessLevel: formAccess,
          status: formStatus,
        });
        onToast('Artikel Knowledge Base diperbarui.');
      } else {
        const created = await knowledgeService.createArticle({
          title: formTitle.trim(),
          category: formCategory.trim() || 'Umum',
          content: formContent.trim(),
          tags,
          accessLevel: formAccess,
          status: formStatus,
        });
        if (resolvingLogId) {
          await knowledgeService.resolveLog(resolvingLogId, created.id);
          void loadLogs();
          onToast('Artikel baru ditambahkan & pertanyaan ditandai selesai.');
        } else {
          onToast('Artikel Knowledge Base berhasil ditambahkan.');
        }
      }
      setEditorOpen(false);
      setResolvingLogId(null);
      await loadArticles();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan artikel.');
    } finally {
      setSavingArticle(false);
    }
  };

  const handleDeleteArticle = async (article: KnowledgeArticle) => {
    setDeletingId(article.id);
    try {
      await knowledgeService.deleteArticle(article.id);
      onToast(`Artikel "${article.title}" dihapus.`);
      await loadArticles();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus artikel.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) {
      onToast('Tempel teks atau FAQ yang ingin diimpor.');
      return;
    }
    setImporting(true);
    try {
      const res = await knowledgeService.importArticles({
        text: importText,
        category: importCategory.trim() || 'FAQ Impor',
        accessLevel: importAccess,
        status: importStatus,
      });
      onToast(`Berhasil mengimpor ${res.importedCount} artikel Knowledge Base.`);
      setImportOpen(false);
      setImportText('');
      await loadArticles();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengimpor artikel FAQ.');
    } finally {
      setImporting(false);
    }
  };

  const handleRunSandbox = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = sandboxQuestion.trim();
    if (!q || sandboxLoading) return;
    setSandboxLoading(true);
    setSandboxError(null);
    try {
      const res = await knowledgeService.runSandbox(q, sandboxScope);
      setSandboxResult({ question: q, ...res });
    } catch (err) {
      setSandboxError(err instanceof Error ? err.message : 'Gagal menjalankan simulasi Q&A.');
      setSandboxResult(null);
    } finally {
      setSandboxLoading(false);
    }
  };

  const handleConvertLogToArticle = (log: KnowledgeQaLog) => {
    const suggestedScope: KnowledgeAccessLevel =
      log.area === 'backoffice' ? 'internal' : log.area === 'member' ? 'member' : 'public';
    openCreateModal({
      title: log.question.slice(0, 120),
      content: '',
      accessLevel: suggestedScope,
      logId: log.id,
    });
  };

  const attentionCount = stats.unanswered + stats.unhelpful;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl bg-white border border-[#14261C]/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#14261C]">
            <BookOpen className="w-5 h-5 text-[#EA580C]" />
            <h2 className="font-display font-extrabold text-lg sm:text-xl leading-tight">
              Knowledge Base & Asisten AI
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#14261C]/65">
            Kelola artikel referensi resmi untuk jawaban anti-halusinasi di Landing Page, Portal Member, dan Back Office.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrOwner && subTab === 'articles' && (
            <>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F7F6F2] hover:bg-[#14261C]/5 border border-[#14261C]/15 text-xs font-bold text-[#14261C] cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                Impor FAQ
              </button>
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] text-xs font-bold text-[#F7F6F2] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Artikel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="cc-subtabs flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubTab('articles')}
          className={`cc-subtab inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
            subTab === 'articles'
              ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
              : 'bg-white text-[#14261C]/75 border-[#14261C]/12 hover:bg-[#14261C]/5'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Artikel Knowledge Base ({articles.length})
        </button>

        {isManagerOrOwner && (
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`cc-subtab inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
              subTab === 'logs'
                ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                : 'bg-white text-[#14261C]/75 border-[#14261C]/12 hover:bg-[#14261C]/5'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Log & Analitik Q&A
            {attentionCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] leading-none">
                {attentionCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setSubTab('sandbox')}
          className={`cc-subtab inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
            subTab === 'sandbox'
              ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
              : 'bg-white text-[#14261C]/75 border-[#14261C]/12 hover:bg-[#14261C]/5'
          }`}
        >
          <FlaskConical className="w-3.5 h-3.5" />
          Uji Coba Q&A (Sandbox)
        </button>

        <button
          type="button"
          onClick={() => setSubTab('ecosystem')}
          className={`cc-subtab inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
            subTab === 'ecosystem'
              ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
              : 'bg-white text-[#14261C]/75 border-[#14261C]/12 hover:bg-[#14261C]/5'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Ecosystem & Stack Hub
        </button>
      </div>

      {/* ================= ARTICLES SUB-TAB ================= */}
      {subTab === 'articles' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, isi, atau tag..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/12 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
              />
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/12 text-xs font-medium text-[#14261C]"
            >
              <option value="all">Semua Kategori</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={filterAccess}
              onChange={(e) => setFilterAccess(e.target.value)}
              className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/12 text-xs font-medium text-[#14261C]"
            >
              <option value="all">Semua Akses</option>
              <option value="public">Publik</option>
              <option value="member">Member</option>
              <option value="internal">Internal</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/12 text-xs font-medium text-[#14261C]"
            >
              <option value="all">Semua Status</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          {!isManagerOrOwner && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0" />
              Mode baca staf: Anda dapat mencari SOP & mencoba Sandbox Q&A. Penambahan/edit artikel hanya oleh Owner atau Manager.
            </div>
          )}

          {loadingArticles ? (
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-10 flex items-center justify-center gap-2 text-xs text-[#14261C]/60">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memuat artikel Knowledge Base...
            </div>
          ) : articleError ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-800 flex items-center justify-between gap-3">
              <span>{articleError}</span>
              <button
                type="button"
                onClick={() => void loadArticles()}
                className="px-3 py-1.5 rounded-full bg-white border border-red-200 font-bold text-red-800 cursor-pointer"
              >
                Muat Ulang
              </button>
            </div>
          ) : articles.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-[#14261C]/25 mx-auto" />
              <p className="font-display font-bold text-sm text-[#14261C]">Belum ada artikel yang cocok</p>
              <p className="text-xs text-[#14261C]/60">
                Ubah filter pencarian atau tambahkan artikel Knowledge Base baru.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {articles.map((article) => {
                const access = ACCESS_META[article.accessLevel];
                return (
                  <div
                    key={article.id}
                    className="rounded-2xl bg-white border border-[#14261C]/10 p-4 flex flex-col justify-between gap-3 hover:border-[#14261C]/25 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${access.badgeClass}`}
                          >
                            {access.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              article.status === 'active'
                                ? 'bg-[#14261C]/5 text-[#14261C] border-[#14261C]/15'
                                : 'bg-orange-50 text-orange-800 border-orange-200'
                            }`}
                          >
                            {article.status === 'active' ? 'Active' : 'Draft'}
                          </span>
                          <span className="text-[10px] font-semibold text-[#14261C]/55">
                            {article.category}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#14261C]/45">
                          {formatShortTime(article.updatedAt)}
                        </span>
                      </div>

                      <h3 className="font-display font-bold text-sm text-[#14261C] leading-snug">
                        {article.title}
                      </h3>

                      <p className="text-xs text-[#14261C]/75 leading-relaxed line-clamp-3 whitespace-pre-line">
                        {article.content}
                      </p>

                      {article.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {article.tags.slice(0, 6).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-md bg-[#F7F6F2] text-[10px] text-[#14261C]/65"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {isManagerOrOwner && (
                      <div className="pt-2.5 border-t border-[#14261C]/8 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(article)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F7F6F2] hover:bg-[#14261C]/8 text-[11px] font-bold text-[#14261C] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === article.id}
                          onClick={() => void handleDeleteArticle(article)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-[11px] font-bold text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingId === article.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= LOGS & ANALYTICS SUB-TAB ================= */}
      {subTab === 'logs' && isManagerOrOwner && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5">
              <p className="text-[11px] font-semibold text-[#14261C]/55">Total Pertanyaan</p>
              <p className="font-display font-extrabold text-2xl text-[#14261C] mt-1">{stats.total}</p>
            </div>
            <div className="rounded-2xl bg-white border border-emerald-200 p-3.5">
              <p className="text-[11px] font-semibold text-emerald-700">Terjawab</p>
              <p className="font-display font-extrabold text-2xl text-emerald-800 mt-1">{stats.answered}</p>
            </div>
            <div className="rounded-2xl bg-white border border-orange-200 p-3.5">
              <p className="text-[11px] font-semibold text-[#C2410C]">Belum Terjawab</p>
              <p className="font-display font-extrabold text-2xl text-[#EA580C] mt-1">{stats.unanswered}</p>
            </div>
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-3.5">
              <p className="text-[11px] font-semibold text-[#14261C]/55 inline-flex items-center gap-1">
                <ThumbsUp className="w-3 h-3 text-emerald-600" /> Membantu
              </p>
              <p className="font-display font-extrabold text-2xl text-[#14261C] mt-1">{stats.helpful}</p>
            </div>
            <div className="rounded-2xl bg-white border border-red-200 p-3.5">
              <p className="text-[11px] font-semibold text-red-700 inline-flex items-center gap-1">
                <ThumbsDown className="w-3 h-3" /> Negatif
              </p>
              <p className="font-display font-extrabold text-2xl text-red-800 mt-1">{stats.unhelpful}</p>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Semua Log' },
                  { id: 'attention', label: 'Perlu Tinjau' },
                  { id: 'unanswered', label: 'Belum Terjawab' },
                  { id: 'negative', label: 'Feedback Negatif' },
                ] as Array<{ id: LogFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                    logFilter === f.id
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#14261C]/75 border-[#14261C]/12 hover:bg-[#14261C]/5'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadLogs()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#14261C]/12 text-xs font-bold text-[#14261C] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          </div>

          {loadingLogs ? (
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-10 flex items-center justify-center gap-2 text-xs text-[#14261C]/60">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memuat log tanya jawab...
            </div>
          ) : logsError ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-800">
              {logsError}
            </div>
          ) : logs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#14261C]/10 p-10 text-center space-y-2">
              <MessageSquareText className="w-8 h-8 text-[#14261C]/25 mx-auto" />
              <p className="font-display font-bold text-sm text-[#14261C]">
                Belum ada riwayat pertanyaan pada filter ini
              </p>
              <p className="text-xs text-[#14261C]/60">
                Pertanyaan dari pengunjung Landing Page dan Portal Member akan tercatat otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-2xl bg-white border border-[#14261C]/10 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            log.answered
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-orange-50 text-[#C2410C] border-orange-200'
                          }`}
                        >
                          {log.answered ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertCircle className="w-3 h-3" />
                          )}
                          {log.answered ? 'Terjawab' : 'Belum Terjawab'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ACCESS_META[log.accessScope].badgeClass}`}
                        >
                          {log.area} · {ACCESS_META[log.accessScope].label}
                        </span>
                        {log.feedback === 'helpful' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <ThumbsUp className="w-2.5 h-2.5" /> Membantu
                          </span>
                        )}
                        {log.feedback === 'unhelpful' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-800 border border-red-200">
                            <ThumbsDown className="w-2.5 h-2.5" /> Belum Membantu
                          </span>
                        )}
                        {log.resolved && log.resolvedArticleId && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            Sudah Ditambahkan ke KB
                          </span>
                        )}
                      </div>
                      <p className="font-display font-bold text-sm text-[#14261C]">
                        “{log.question}”
                      </p>
                      <p className="text-xs text-[#14261C]/75 leading-relaxed whitespace-pre-line">
                        {log.answer}
                      </p>
                    </div>
                    <span className="text-[10px] text-[#14261C]/45 shrink-0">
                      {formatShortTime(log.createdAt)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[#14261C]/8 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {log.sources.length > 0 ? (
                        log.sources.map((src) => (
                          <span
                            key={src.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F6F2] text-[10px] font-medium text-[#14261C]/70"
                          >
                            <BookOpen className="w-2.5 h-2.5" />
                            {src.title}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-[#14261C]/45">Tidak ada rujukan artikel</span>
                      )}
                    </div>

                    {(!log.answered || log.feedback === 'unhelpful') && !log.resolvedArticleId && (
                      <button
                        type="button"
                        onClick={() => handleConvertLogToArticle(log)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Tambah ke Knowledge Base
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= SANDBOX SUB-TAB ================= */}
      {subTab === 'sandbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#14261C]/10 p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-sm text-[#14261C] inline-flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-[#EA580C]" />
                Simulasi Peran Pengguna
              </h3>
              <p className="text-xs text-[#14261C]/65">
                Uji coba apakah pertanyaan terjawab sesuai batas hak akses tanpa mencatat ke log produksi.
              </p>
            </div>

            <div className="space-y-2">
              {(['public', 'member', 'internal'] as KnowledgeAccessLevel[]).map((level) => {
                const meta = ACCESS_META[level];
                const active = sandboxScope === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSandboxScope(level)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                        : 'bg-[#F7F6F2] text-[#14261C] border-[#14261C]/10 hover:border-[#14261C]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-xs">{meta.label}</span>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#F5B700]" />}
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-[#F7F6F2]/75' : 'text-[#14261C]/60'
                      }`}
                    >
                      {meta.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleRunSandbox} className="space-y-2.5 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Cek orderan hari ini & peak hour',
                  'Analisa resep & HPP',
                  'Apa SOP tutup shift kasir?',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setSandboxQuestion(sample)}
                    className="px-2.5 py-1 rounded-full bg-[#F7F6F2] hover:bg-[#14261C]/8 border border-[#14261C]/12 text-[10px] font-semibold text-[#14261C] cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <textarea
                value={sandboxQuestion}
                onChange={(e) => setSandboxQuestion(e.target.value)}
                rows={3}
                placeholder="Contoh: Cek orderan hari ini, Analisa resep Orochi, atau Berapa diskon tier Reserve?"
                className="w-full p-3 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C] resize-none"
              />
              <button
                type="submit"
                disabled={sandboxLoading || !sandboxQuestion.trim()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {sandboxLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Uji Jawaban AI ({ACCESS_META[sandboxScope].label})
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#14261C]/10 p-4 sm:p-5 space-y-3 min-h-[260px]">
            <div className="flex items-center justify-between border-b border-[#14261C]/8 pb-2.5">
              <p className="font-display font-bold text-sm text-[#14261C] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#EA580C]" />
                Hasil Simulasi
              </p>
              {sandboxResult && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    sandboxResult.answered
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-orange-50 text-[#C2410C] border-orange-200'
                  }`}
                >
                  {sandboxResult.answered ? 'Terjawab dari KB' : 'Di Luar Cakupan / Tidak Ditemukan'}
                </span>
              )}
            </div>

            {sandboxError ? (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800">
                {sandboxError}
              </div>
            ) : !sandboxResult ? (
              <div className="h-44 flex flex-col items-center justify-center text-center gap-2 text-[#14261C]/50">
                <FlaskConical className="w-8 h-8 opacity-40" />
                <p className="text-xs max-w-xs">
                  Pilih peran simulasi di kiri, lalu ketik pertanyaan untuk memastikan filter akses dan jawaban anti-halusinasi bekerja tepat.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#F7F6F2] p-3 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50 mb-1">
                    Pertanyaan · Simulasi {ACCESS_META[sandboxResult.simulatedScope].label}
                  </p>
                  <p className="font-semibold text-[#14261C]">{sandboxResult.question}</p>
                </div>

                <div className="rounded-xl border border-[#14261C]/12 p-3.5 text-xs sm:text-sm text-[#14261C] leading-relaxed whitespace-pre-line">
                  {sandboxResult.answer}
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#14261C]/50">
                    Rujukan Artikel yang Digunakan
                  </p>
                  {sandboxResult.sources.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {sandboxResult.sources.map((src) => (
                        <span
                          key={src.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14261C]/5 border border-[#14261C]/12 text-[11px] font-semibold text-[#14261C]"
                        >
                          <BookOpen className="w-3 h-3" />
                          {src.category && src.category !== src.title
                            ? `${src.category} · ${src.title}`
                            : src.title}
                          <span className="text-[#14261C]/50">({ACCESS_META[src.accessLevel].label})</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#14261C]/55">
                      Tidak ada artikel yang memenuhi syarat akses {ACCESS_META[sandboxResult.simulatedScope].label}.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ECOSYSTEM & STACK HUB SUB-TAB ================= */}
      {subTab === 'ecosystem' && (
        <EcosystemStackHubTab isManagerOrOwner={isManagerOrOwner} onToast={onToast} />
      )}

      {/* ================= ARTICLE EDITOR MODAL ================= */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveArticle}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-[#14261C]/10 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#14261C]/8 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#14261C]">
                  {editingArticle ? 'Edit Artikel Knowledge Base' : 'Tambah Artikel Knowledge Base'}
                </h3>
                {resolvingLogId && (
                  <p className="text-[11px] text-[#EA580C] font-semibold mt-0.5">
                    Menjawab pertanyaan belum terjawab dari Log Q&A
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F7F6F2] flex items-center justify-center text-[#14261C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">
                  Judul Artikel *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  maxLength={140}
                  placeholder="Contoh: Kebijakan Reservasi Meja Grup"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">Kategori</label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    list="koji-kb-categories"
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
                  />
                  <datalist id="koji-kb-categories">
                    {availableCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">
                    Tingkat Akses
                  </label>
                  <select
                    value={formAccess}
                    onChange={(e) => setFormAccess(e.target.value as KnowledgeAccessLevel)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
                  >
                    <option value="public">Publik (Semua)</option>
                    <option value="member">Member (Login)</option>
                    <option value="internal">Internal (Admin/Staf)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as KnowledgeStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">
                  Isi / Konten Referensi *
                </label>
                <textarea
                  required
                  rows={6}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  maxLength={6000}
                  placeholder="Tulis informasi resmi yang jelas dan faktual agar AI dapat menjawab secara akurat tanpa mengarang..."
                  className="w-full p-3.5 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C] leading-relaxed focus:outline-none focus:border-[#14261C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#14261C]/75 mb-1">
                  Tag (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="reservasi, meja, grup, event, indoor"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#14261C]/8">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-full bg-[#F7F6F2] text-xs font-bold text-[#14261C] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingArticle}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] disabled:opacity-50 text-xs font-bold text-[#F7F6F2] cursor-pointer"
              >
                {savingArticle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingArticle ? 'Simpan Perubahan' : 'Simpan Artikel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= BULK IMPORT MODAL ================= */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleImportSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-[#14261C]/10 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#14261C]/8 pb-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#14261C]">
                  Impor Cepat Teks / FAQ
                </h3>
                <p className="text-[11px] text-[#14261C]/60">
                  Format didukung: pasangan <span className="font-semibold">Q: ... / A: ...</span> atau blok dipisahkan <span className="font-semibold">---</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F7F6F2] flex items-center justify-center text-[#14261C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={importCategory}
                onChange={(e) => setImportCategory(e.target.value)}
                placeholder="Kategori"
                className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
              />
              <select
                value={importAccess}
                onChange={(e) => setImportAccess(e.target.value as KnowledgeAccessLevel)}
                className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
              >
                <option value="public">Publik</option>
                <option value="member">Member</option>
                <option value="internal">Internal</option>
              </select>
              <select
                value={importStatus}
                onChange={(e) => setImportStatus(e.target.value as KnowledgeStatus)}
                className="px-3 py-2 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C]"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <textarea
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`Q: Apakah boleh membawa laptop untuk kerja seharian?\nA: Boleh sekali, tersedia stopkontak di tiap meja dan Wi-Fi gratis.\n---\nQ: Apakah tersedia susu oat atau plant-based?\nA: Tersedia upgrade Oat Milk dengan tambahan biaya Rp 8.000.`}
              className="w-full p-3.5 rounded-xl bg-[#F7F6F2] border border-[#14261C]/15 text-xs text-[#14261C] leading-relaxed focus:outline-none focus:border-[#14261C]"
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#14261C]/8">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-full bg-[#F7F6F2] text-xs font-bold text-[#14261C] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={importing}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] disabled:opacity-50 text-xs font-bold text-[#F7F6F2] cursor-pointer"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Proses Impor
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
