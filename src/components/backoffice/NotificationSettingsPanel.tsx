import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Save, Send, Volume2, VolumeX } from 'lucide-react';
import {
  type NotificationPriority,
  type NotificationTemplate,
  type SoundPreset,
  fetchNotificationConfig,
  getUserNotifMuted,
  playNotificationSound,
  saveNotificationConfig,
  sendTestNotification,
  setUserNotifMuted,
} from '../../services/notificationService';

interface NotificationSettingsPanelProps {
  resolveBearer: () => Promise<string | null>;
  canEdit: boolean;
  onToast: (msg: string) => void;
}

const SOUND_OPTIONS: Array<{ value: SoundPreset; label: string }> = [
  { value: 'none', label: 'Tanpa Suara' },
  { value: 'chime', label: 'Chime Lembut' },
  { value: 'bell', label: 'Bell Bar' },
  { value: 'ping', label: 'Ping Singkat' },
];

const PRIORITY_OPTIONS: Array<{ value: NotificationPriority; label: string }> = [
  { value: 'low', label: 'Rendah' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Tinggi' },
  { value: 'urgent', label: 'Urgent' },
];

export const NotificationSettingsPanel: React.FC<NotificationSettingsPanelProps> = ({
  resolveBearer,
  canEdit,
  onToast,
}) => {
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => getUserNotifMuted('staff'));
  const [selectedKey, setSelectedKey] = useState<string>('order:created');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const bearer = await resolveBearer();
        const cfg = await fetchNotificationConfig(bearer);
        if (!active) return;
        setTemplates(cfg.templates);
        if (cfg.templates.length > 0 && !cfg.templates.some((t) => t.eventKey === selectedKey)) {
          setSelectedKey(cfg.templates[0].eventKey);
        }
      } catch (err) {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Gagal memuat template notifikasi.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = templates.find((t) => t.eventKey === selectedKey) || templates[0];

  const updateTemplate = (eventKey: string, patch: Partial<NotificationTemplate>) => {
    setTemplates((prev) =>
      prev.map((item) => (item.eventKey === eventKey ? { ...item, ...patch } : item))
    );
  };

  const updateChannel = (
    eventKey: string,
    channel: keyof NotificationTemplate['channels'],
    value: boolean
  ) => {
    setTemplates((prev) =>
      prev.map((item) =>
        item.eventKey === eventKey
          ? { ...item, channels: { ...item.channels, [channel]: value } }
          : item
      )
    );
  };

  const handleSave = async () => {
    if (!canEdit) {
      onToast('Hanya Owner / Manager yang dapat menyimpan template notifikasi.');
      return;
    }
    setSaving(true);
    try {
      const bearer = await resolveBearer();
      const saved = await saveNotificationConfig(templates, bearer);
      setTemplates(saved.templates);
      onToast('Template notifikasi & suara berhasil disimpan untuk seluruh tim.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan notifikasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (tpl: NotificationTemplate) => {
    setTestingKey(tpl.eventKey);
    try {
      if (!muted) {
        playNotificationSound(tpl.soundPreset, tpl.volume);
      }
      const bearer = await resolveBearer();
      await sendTestNotification(tpl.eventKey, bearer);
      onToast(`Test notifikasi "${tpl.label}" dikirim ke semua tab aktif.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim test notifikasi.');
    } finally {
      setTestingKey(null);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setUserNotifMuted('staff', next);
    onToast(next ? 'Suara notifikasi di perangkat ini dibisukan.' : 'Suara notifikasi diaktifkan kembali.');
  };

  const requestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onToast('Browser ini belum mendukung notifikasi desktop.');
      return;
    }
    const perm = await Notification.requestPermission();
    onToast(
      perm === 'granted'
        ? 'Izin notifikasi browser aktif!'
        : 'Izin notifikasi browser belum diberikan.'
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#14261C]/12 rounded-xl p-5 text-xs text-[#14261C]/60">
        Memuat registry &amp; template notifikasi...
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#14261C]/12 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14261C]/10 pb-3">
        <div>
          <h3 className="font-bold text-sm m-0 text-[#14261C] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#EA580C]" />
            Notifikasi &amp; Template Real-Time
          </h3>
          <p className="text-[11px] text-[#14261C]/60 m-0 mt-0.5">
            Atur judul, isi, variabel dinamis, suara alert, dan channel per event. Variabel:{' '}
            <span className="font-mono">{'{{orderCode}} {{table}} {{eta}} {{points}} {{customerName}} {{message}}'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              muted
                ? 'bg-neutral-100 text-neutral-600 border-neutral-300'
                : 'bg-[#F7F6F2] text-[#14261C] border-[#14261C]/20'
            }`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {muted ? 'Suara Dibisukan' : 'Suara Aktif'}
          </button>
          <button
            type="button"
            onClick={() => void requestPushPermission()}
            className="px-3 py-1.5 rounded-lg border border-[#14261C]/15 bg-white hover:bg-[#F7F6F2] text-[#14261C] text-xs font-semibold cursor-pointer"
          >
            Izin Push Browser
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-3.5 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Semua'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Event List */}
        <div className="lg:col-span-4 space-y-1.5">
          {templates.map((tpl) => {
            const active = current?.eventKey === tpl.eventKey;
            return (
              <button
                key={tpl.eventKey}
                type="button"
                onClick={() => setSelectedKey(tpl.eventKey)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                    : 'bg-[#F7F6F2]/60 hover:bg-[#F7F6F2] text-[#14261C] border-[#14261C]/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{tpl.label}</div>
                  <div
                    className={`text-[11px] font-mono truncate ${
                      active ? 'text-[#F7F6F2]/65' : 'text-[#14261C]/55'
                    }`}
                  >
                    {tpl.eventKey}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    tpl.enabled
                      ? active
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-emerald-100 text-emerald-700'
                      : 'bg-neutral-200 text-neutral-500'
                  }`}
                  title={tpl.enabled ? 'Aktif' : 'Nonaktif'}
                >
                  {tpl.enabled ? <Check className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Editor */}
        {current && (
          <div className="lg:col-span-8 rounded-xl border border-[#14261C]/12 bg-[#F7F6F2]/50 p-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-[#14261C] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={current.enabled}
                  onChange={(e) =>
                    updateTemplate(current.eventKey, { enabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#EA580C]"
                />
                Aktifkan Event: {current.label}
              </label>

              <button
                type="button"
                disabled={testingKey === current.eventKey}
                onClick={() => void handleTest(current)}
                className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {testingKey === current.eventKey ? 'Mengirim...' : 'Test Kirim'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#14261C]/75">
                  Template Judul
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={current.titleTemplate}
                  onChange={(e) =>
                    updateTemplate(current.eventKey, { titleTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#14261C]/15 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#14261C]/75">
                  Template Isi Pesan
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={current.bodyTemplate}
                  onChange={(e) =>
                    updateTemplate(current.eventKey, { bodyTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#14261C]/15 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#14261C]/75">
                  Suara Alert
                </label>
                <div className="flex gap-1.5">
                  <select
                    disabled={!canEdit}
                    value={current.soundPreset}
                    onChange={(e) =>
                      updateTemplate(current.eventKey, {
                        soundPreset: e.target.value as SoundPreset,
                      })
                    }
                    className="flex-1 px-3 py-2 rounded-lg bg-white border border-[#14261C]/15 text-xs text-[#14261C]"
                  >
                    {SOUND_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => playNotificationSound(current.soundPreset, current.volume)}
                    className="px-2.5 rounded-lg border border-[#14261C]/15 bg-white hover:bg-[#14261C] hover:text-white text-[11px] font-semibold cursor-pointer"
                    title="Dengarkan suara"
                  >
                    Play
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#14261C]/75">
                  Volume ({current.volume}%) · Prioritas
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    value={current.volume}
                    onChange={(e) =>
                      updateTemplate(current.eventKey, { volume: Number(e.target.value) })
                    }
                    className="flex-1 accent-[#14261C]"
                  />
                  <select
                    disabled={!canEdit}
                    value={current.priority}
                    onChange={(e) =>
                      updateTemplate(current.eventKey, {
                        priority: e.target.value as NotificationPriority,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg bg-white border border-[#14261C]/15 text-xs text-[#14261C]"
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[#14261C]/10">
              <div className="text-[11px] font-semibold text-[#14261C]/75">Channel Pengiriman</div>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ['toast', 'Toast In-App'],
                    ['drawer', 'Drawer / Nerve Feed'],
                    ['browserPush', 'Push Browser'],
                    ['webhook', 'Webhook (Server Env)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={current.channels[key]}
                      onChange={(e) => updateChannel(current.eventKey, key, e.target.checked)}
                      className="accent-[#14261C]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
