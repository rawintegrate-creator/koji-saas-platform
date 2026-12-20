export type KnowledgeAccessLevel = 'public' | 'member' | 'internal';
export type KnowledgeStatus = 'active' | 'draft';
export type KnowledgeArea = 'landing' | 'member' | 'backoffice' | 'sandbox';
export type KnowledgeFeedback = 'helpful' | 'unhelpful' | null;

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  tags: string[];
  accessLevel: KnowledgeAccessLevel;
  status: KnowledgeStatus;
  createdBy?: string;
  updatedBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeSourceRef {
  id: string;
  title: string;
  category: string;
  accessLevel: KnowledgeAccessLevel;
}

export interface KnowledgeQaLog {
  id: string;
  question: string;
  answer: string;
  answered: boolean;
  area: KnowledgeArea;
  accessScope: KnowledgeAccessLevel;
  actorType: 'guest' | 'member' | 'staff';
  actorId?: string;
  actorName?: string;
  sources: KnowledgeSourceRef[];
  feedback: KnowledgeFeedback;
  resolved: boolean;
  resolvedArticleId?: string;
  createdAt: number;
}

export interface MemberKnowledgeMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answered?: boolean;
  sources?: KnowledgeSourceRef[];
  followUps?: string[];
  logId?: string;
  feedback?: KnowledgeFeedback;
  createdAt: number;
}

export interface KnowledgeOrderStatusCard {
  orderNumber: string;
  status: string;
  statusLabel: string;
  serviceMode: string;
  tableNumber?: string;
  itemCount?: number;
  total?: number;
  updatedAt?: number;
}

export interface KnowledgeAskResponse {
  answer: string;
  answered: boolean;
  sources: KnowledgeSourceRef[];
  followUps?: string[];
  typingDelayMs?: number;
  orderStatus?: KnowledgeOrderStatusCard | null;
  engine?: 'gemini' | 'local';
  accessScope: KnowledgeAccessLevel;
  logId?: string;
  history?: MemberKnowledgeMessage[];
}

export interface KnowledgeLogsStats {
  total: number;
  answered: number;
  unanswered: number;
  helpful: number;
  unhelpful: number;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

export const knowledgeService = {
  async ask(
    question: string,
    area: KnowledgeArea,
    context?: { lastSourceIds?: string[]; turnIndex?: number }
  ): Promise<KnowledgeAskResponse> {
    const res = await fetch('/api/knowledge/ask', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify({
        question,
        area,
        lastSourceIds: context?.lastSourceIds,
        turnIndex: context?.turnIndex,
      }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memperoleh jawaban dari Asisten KOJI.'));
    }
    return (await res.json()) as KnowledgeAskResponse;
  },

  async getMemberHistory(): Promise<{ messages: MemberKnowledgeMessage[]; authenticated: boolean }> {
    const res = await fetch('/api/knowledge/history', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      return { messages: [], authenticated: false };
    }
    return (await res.json()) as { messages: MemberKnowledgeMessage[]; authenticated: boolean };
  },

  async clearMemberHistory(): Promise<void> {
    const res = await fetch('/api/knowledge/history', {
      method: 'DELETE',
      headers: JSON_HEADERS,
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menghapus riwayat percakapan.'));
    }
  },

  async submitFeedback(logId: string, feedback: 'helpful' | 'unhelpful'): Promise<void> {
    const res = await fetch(`/api/knowledge/logs/${encodeURIComponent(logId)}/feedback`, {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ feedback }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menyimpan umpan balik.'));
    }
  },

  async listArticles(filters?: {
    q?: string;
    category?: string;
    accessLevel?: string;
    status?: string;
  }): Promise<KnowledgeArticle[]> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.accessLevel && filters.accessLevel !== 'all') params.set('accessLevel', filters.accessLevel);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    const qs = params.toString();
    const res = await fetch(`/api/knowledge/articles${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memuat daftar artikel Knowledge Base.'));
    }
    const data = (await res.json()) as { articles: KnowledgeArticle[] };
    return data.articles || [];
  },

  async createArticle(payload: {
    title: string;
    category: string;
    content: string;
    tags: string[];
    accessLevel: KnowledgeAccessLevel;
    status: KnowledgeStatus;
  }): Promise<KnowledgeArticle> {
    const res = await fetch('/api/knowledge/articles', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menambah artikel Knowledge Base.'));
    }
    const data = (await res.json()) as { article: KnowledgeArticle };
    return data.article;
  },

  async updateArticle(
    id: string,
    payload: Partial<{
      title: string;
      category: string;
      content: string;
      tags: string[];
      accessLevel: KnowledgeAccessLevel;
      status: KnowledgeStatus;
    }>
  ): Promise<KnowledgeArticle> {
    const res = await fetch(`/api/knowledge/articles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memperbarui artikel.'));
    }
    const data = (await res.json()) as { article: KnowledgeArticle };
    return data.article;
  },

  async deleteArticle(id: string): Promise<void> {
    const res = await fetch(`/api/knowledge/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: JSON_HEADERS,
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menghapus artikel.'));
    }
  },

  async importArticles(payload: {
    text: string;
    category: string;
    accessLevel: KnowledgeAccessLevel;
    status: KnowledgeStatus;
  }): Promise<{ importedCount: number; articles: KnowledgeArticle[] }> {
    const res = await fetch('/api/knowledge/articles/import', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal mengimpor artikel FAQ.'));
    }
    return (await res.json()) as { importedCount: number; articles: KnowledgeArticle[] };
  },

  async listLogs(filter: 'all' | 'unanswered' | 'negative' | 'attention' = 'all'): Promise<{
    logs: KnowledgeQaLog[];
    stats: KnowledgeLogsStats;
  }> {
    const res = await fetch(`/api/knowledge/logs?filter=${encodeURIComponent(filter)}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memuat log tanya jawab.'));
    }
    return (await res.json()) as { logs: KnowledgeQaLog[]; stats: KnowledgeLogsStats };
  },

  async resolveLog(id: string, articleId?: string): Promise<void> {
    const res = await fetch(`/api/knowledge/logs/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ articleId }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menandai pertanyaan selesai.'));
    }
  },

  async runSandbox(
    question: string,
    simulatedScope: KnowledgeAccessLevel
  ): Promise<{
    answer: string;
    answered: boolean;
    sources: KnowledgeSourceRef[];
    followUps?: string[];
    typingDelayMs?: number;
    orderStatus?: KnowledgeOrderStatusCard | null;
    engine?: 'gemini' | 'local';
    simulatedScope: KnowledgeAccessLevel;
  }> {
    const res = await fetch('/api/knowledge/sandbox', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ question, simulatedScope }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal menjalankan simulasi Q&A.'));
    }
    return (await res.json()) as {
      answer: string;
      answered: boolean;
      sources: KnowledgeSourceRef[];
      followUps?: string[];
      typingDelayMs?: number;
      orderStatus?: KnowledgeOrderStatusCard | null;
      engine?: 'gemini' | 'local';
      simulatedScope: KnowledgeAccessLevel;
    };
  },

  async getGuideArticles(q?: string): Promise<{
    articles: KnowledgeArticle[];
    accessScope: KnowledgeAccessLevel;
  }> {
    const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    const res = await fetch(`/api/knowledge/guide${qs}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memuat Panduan Member.'));
    }
    return (await res.json()) as {
      articles: KnowledgeArticle[];
      accessScope: KnowledgeAccessLevel;
    };
  },

  async getEcosystemStatus(): Promise<{
    geminiConfigured: boolean;
    n8nConfigured: boolean;
    ordersCount: number;
    articlesCount: number;
    unansweredCount: number;
  }> {
    const res = await fetch('/api/knowledge/ecosystem/status', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal memuat status ekosistem.'));
    }
    return (await res.json()) as {
      geminiConfigured: boolean;
      n8nConfigured: boolean;
      ordersCount: number;
      articlesCount: number;
      unansweredCount: number;
    };
  },

  async triggerN8nTest(event: string): Promise<{ ok: boolean; status: number; message: string }> {
    const res = await fetch('/api/knowledge/ecosystem/n8n-test', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      body: JSON.stringify({ event }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Gagal mengirim ping webhook n8n.'));
    }
    return (await res.json()) as { ok: boolean; status: number; message: string };
  },
};
