import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CircleAlert,
  Copy,
  Megaphone,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { SaasApiClient } from '../../services/saasApi';

const CHANNELS = [
  { id: 'instagram_feed', label: 'Instagram Feed' },
  { id: 'instagram_reels', label: 'Instagram Reels' },
  { id: 'instagram_story', label: 'Instagram Story' },
  { id: 'tiktok', label: 'TikTok Video' },
  { id: 'whatsapp_broadcast', label: 'WhatsApp Promo' },
  { id: 'email_campaign', label: 'Email Newsletter' },
  { id: 'in_store_promo', label: 'In-Store / TV Promo' },
];

const STATUS_STYLE: Record<string, string> = {
  idea: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  draft: 'bg-amber-50 text-amber-800 border-amber-200',
  scheduled: 'bg-sky-50 text-sky-800 border-sky-200',
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export function ContentCalendarStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [items, setItems] = useState<any[]>([]);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [channelFilter, setChannelFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    channel: 'instagram_reels',
    campaignName: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: '11:00',
    status: 'scheduled',
    caption: '',
    hashtags: '#kopi #kuliner #promo',
    mediaUrl: '',
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.marketingCalendar({ month, channel: channelFilter || undefined });
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load content calendar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug, month, channelFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.createCalendarItem(form);
      setForm((f) => ({ ...f, title: '', caption: '', mediaUrl: '' }));
      setNotice('Content scheduled to tenant Marketing Calendar.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create calendar entry.');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    await api.updateCalendarItem(id, { status });
    setNotice(`Status updated to ${status.toUpperCase()}.`);
    await load();
  };

  const handleDelete = async (id: string) => {
    await api.deleteCalendarItem(id);
    setNotice('Content item removed.');
    await load();
  };

  const copyCaption = (item: any) => {
    const txt = `${item.caption || item.title}\n\n${item.hashtags || ''}`.trim();
    navigator.clipboard?.writeText(txt).then(() => setNotice('Caption & hashtags copied to clipboard.'));
  };

  const counts = useMemo(() => {
    const m: Record<string, number> = { idea: 0, draft: 0, scheduled: 0, published: 0 };
    items.forEach((i) => {
      m[i.status] = (m[i.status] || 0) + 1;
    });
    return m;
  }, [items]);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="koji-saas-badge bg-[#1A3A24] text-white">CONTENT CALENDAR</span>
            <span className="koji-saas-badge bg-white/75 text-[#2E3F30] border-white">Instagram · TikTok · WA · Campaign</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#16281B] mt-1">
            Marketing Content Calendar &amp; Campaign Planner
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6A5C]">
            Plan, schedule, and track every social post, promo campaign, and broadcast per tenant.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            className="koji-glass-pill px-3.5 py-2 text-xs font-semibold text-[#1B281D] outline-none"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <select
            className="koji-glass-pill px-3.5 py-2 text-xs font-semibold text-[#1B281D] outline-none"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
          >
            <option value="">All Channels</option>
            {CHANNELS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void load()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2"><CircleAlert className="w-4 h-4" />{error}</div>}
      {notice && <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{notice}</div>}

      {/* Summary Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Ideas', val: counts.idea },
          { label: 'Drafts', val: counts.draft },
          { label: 'Scheduled', val: counts.scheduled },
          { label: 'Published', val: counts.published },
        ].map((s) => (
          <div key={s.label} className="koji-saas-card p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6A5C]">{s.label}</div>
            <div className="text-2xl font-extrabold text-[#16281B] mt-1">{s.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Create Content Form */}
        <form onSubmit={handleCreate} className="koji-saas-card p-5 lg:col-span-4 space-y-3 h-fit">
          <div className="flex items-center gap-2 text-sm font-bold text-[#16281B]">
            <Plus className="w-4 h-4 text-[#596B42]" />
            <span>Schedule New Content / Campaign</span>
          </div>
          <input
            required
            className="koji-saas-input text-xs"
            placeholder="Content title (e.g. Weekend Matcha Buy 1 Get 1)"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              className="koji-saas-input text-xs"
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
            >
              {CHANNELS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              className="koji-saas-input text-xs"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="idea">Idea</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published</option>
            </select>
            <input
              type="date"
              required
              className="koji-saas-input text-xs"
              value={form.scheduledDate}
              onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
            />
            <input
              type="time"
              className="koji-saas-input text-xs"
              value={form.scheduledTime}
              onChange={(e) => setForm({ ...form, scheduledTime: e.target.value })}
            />
          </div>
          <input
            className="koji-saas-input text-xs"
            placeholder="Campaign tag (e.g. Payday Promo, Ramadhan)"
            value={form.campaignName}
            onChange={(e) => setForm({ ...form, campaignName: e.target.value })}
          />
          <textarea
            rows={3}
            className="koji-saas-input text-xs"
            placeholder="Write caption / copy..."
            value={form.caption}
            onChange={(e) => setForm({ ...form, caption: e.target.value })}
          />
          <input
            className="koji-saas-input text-xs"
            placeholder="#hashtags"
            value={form.hashtags}
            onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
          />
          <button type="submit" className="koji-saas-btn-primary w-full py-2.5 text-xs">
            Add to Content Calendar
          </button>
        </form>

        {/* Calendar Timeline List */}
        <div className="koji-saas-card p-5 lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#16281B]">
              <Calendar className="w-4 h-4 text-[#596B42]" />
              <span>Schedule for {month} ({items.length})</span>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#5A6A5C]">
              No content planned for {month}. Use the form on the left to schedule Instagram Reels, TikTok, or WhatsApp campaigns.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const chLabel = CHANNELS.find((c) => c.id === item.channel)?.label || item.channel;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-white/65 border border-white/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#1A3A24] bg-[#596B42]/12 px-2 py-0.5 rounded-full">
                          {item.scheduled_date} · {item.scheduled_time}
                        </span>
                        <span className="koji-saas-badge bg-white text-[#2E3F30] border-[#DCE0DC]">
                          <Megaphone className="w-3 h-3 text-[#596B42]" />
                          {chLabel}
                        </span>
                        {item.campaign_name && (
                          <span className="text-[10px] font-semibold text-[#596B42]">#{item.campaign_name}</span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-[#16281B]">{item.title}</div>
                      {item.caption && <p className="text-xs text-[#5A6A5C] line-clamp-2">{item.caption}</p>}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        className={`text-[11px] font-semibold rounded-full px-2.5 py-1 border outline-none ${
                          STATUS_STYLE[item.status] || STATUS_STYLE.draft
                        }`}
                        value={item.status}
                        onChange={(e) => void handleStatusChange(item.id, e.target.value)}
                      >
                        <option value="idea">Idea</option>
                        <option value="draft">Draft</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="published">Published</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => copyCaption(item)}
                        title="Copy caption & hashtags"
                        className="p-1.5 rounded-full bg-white/80 border border-white text-[#2E3F30] hover:text-[#1A3A24]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        title="Delete"
                        className="p-1.5 rounded-full bg-white/80 border border-white text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
