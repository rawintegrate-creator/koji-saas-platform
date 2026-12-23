import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic } from './opsStore';
import type { ResolvedStaffCaller } from './staffAuth';

export type NotificationEventKey =
  | 'order:created'
  | 'order:preparing'
  | 'order:ready'
  | 'order:completed'
  | 'order:cancelled'
  | 'chat:message'
  | 'table:service'
  | 'stock:low'
  | 'shift:closed';

export type SoundPreset = 'none' | 'chime' | 'bell' | 'ping';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';
export type NotificationTargetRole = 'owner' | 'manager' | 'admin' | 'warehouse' | 'kasir' | 'barista' | 'runner' | 'customer';

export interface NotificationTemplate {
  eventKey: NotificationEventKey;
  label: string;
  enabled: boolean;
  titleTemplate: string;
  bodyTemplate: string;
  soundPreset: SoundPreset;
  volume: number; // 0-100
  priority: NotificationPriority;
  targetRoles: NotificationTargetRole[];
  channels: {
    toast: boolean;
    drawer: boolean;
    browserPush: boolean;
    webhook: boolean;
  };
}

export interface NotificationConfigStore {
  templates: NotificationTemplate[];
  updatedAt: number;
  updatedBy: string;
}

export interface RenderedNotificationEvent {
  id: string;
  eventKey: NotificationEventKey;
  title: string;
  body: string;
  soundPreset: SoundPreset;
  volume: number;
  priority: NotificationPriority;
  targetRoles: NotificationTargetRole[];
  channels: NotificationTemplate['channels'];
  orderId?: string;
  isTest?: boolean;
  createdAt: number;
}

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    eventKey: 'order:created',
    label: 'Pesanan Baru Masuk',
    enabled: true,
    titleTemplate: 'Order Baru {{orderCode}}',
    bodyTemplate: '{{customerName}} · {{table}} — segera cek antrean.',
    soundPreset: 'bell',
    volume: 75,
    priority: 'high',
    targetRoles: ['owner', 'manager', 'kasir', 'barista'],
    channels: { toast: true, drawer: true, browserPush: true, webhook: false },
  },
  {
    eventKey: 'order:preparing',
    label: 'Pesanan Mulai Diracik',
    enabled: true,
    titleTemplate: 'Sedang Diracik · {{orderCode}}',
    bodyTemplate: 'Barista sedang menyiapkan pesananmu. Estimasi {{eta}}.',
    soundPreset: 'chime',
    volume: 60,
    priority: 'normal',
    targetRoles: ['customer'],
    channels: { toast: true, drawer: true, browserPush: true, webhook: false },
  },
  {
    eventKey: 'order:ready',
    label: 'Pesanan Siap Diambil',
    enabled: true,
    titleTemplate: 'Pesanan Siap! {{orderCode}}',
    bodyTemplate: 'Pesanan untuk {{table}} sudah siap di bar KOJI SPACE.',
    soundPreset: 'chime',
    volume: 80,
    priority: 'high',
    targetRoles: ['customer', 'kasir'],
    channels: { toast: true, drawer: true, browserPush: true, webhook: false },
  },
  {
    eventKey: 'order:completed',
    label: 'Pesanan Selesai & Poin Masuk',
    enabled: true,
    titleTemplate: 'Terima Kasih · {{orderCode}}',
    bodyTemplate: 'Pesanan selesai! Kamu mendapat +{{points}} poin KOJI.',
    soundPreset: 'ping',
    volume: 55,
    priority: 'normal',
    targetRoles: ['customer'],
    channels: { toast: true, drawer: true, browserPush: false, webhook: false },
  },
  {
    eventKey: 'order:cancelled',
    label: 'Pesanan Dibatalkan / Void',
    enabled: true,
    titleTemplate: 'Order Dibatalkan · {{orderCode}}',
    bodyTemplate: 'Pesanan {{orderCode}} ({{table}}) telah dibatalkan.',
    soundPreset: 'ping',
    volume: 65,
    priority: 'high',
    targetRoles: ['owner', 'manager', 'kasir', 'customer'],
    channels: { toast: true, drawer: true, browserPush: false, webhook: false },
  },
  {
    eventKey: 'chat:message',
    label: 'Pesan Chat Order Baru',
    enabled: true,
    titleTemplate: 'Chat {{orderCode}} · {{customerName}}',
    bodyTemplate: '{{message}}',
    soundPreset: 'ping',
    volume: 70,
    priority: 'normal',
    targetRoles: ['owner', 'manager', 'kasir', 'barista', 'customer'],
    channels: { toast: true, drawer: true, browserPush: true, webhook: false },
  },
  {
    eventKey: 'table:service',
    label: 'Panggilan Bantuan Meja',
    enabled: true,
    titleTemplate: 'Panggilan Meja {{table}}',
    bodyTemplate: '{{customerName}} meminta bantuan: {{message}}',
    soundPreset: 'bell',
    volume: 85,
    priority: 'urgent',
    targetRoles: ['owner', 'manager', 'kasir', 'barista'],
    channels: { toast: true, drawer: true, browserPush: true, webhook: false },
  },
  {
    eventKey: 'stock:low',
    label: 'Peringatan Stok Menipis',
    enabled: true,
    titleTemplate: 'Stok Menipis · {{message}}',
    bodyTemplate: 'Segera cek gudang atau nonaktifkan item jika habis.',
    soundPreset: 'ping',
    volume: 50,
    priority: 'high',
    targetRoles: ['owner', 'manager'],
    channels: { toast: true, drawer: true, browserPush: false, webhook: false },
  },
  {
    eventKey: 'shift:closed',
    label: 'Laporan Tutup Shift',
    enabled: true,
    titleTemplate: 'Shift Ditutup · {{staffName}}',
    bodyTemplate: 'Rekonsiliasi kas laci telah disimpan. Cek selisih di Ringkasan.',
    soundPreset: 'chime',
    volume: 60,
    priority: 'normal',
    targetRoles: ['owner', 'manager'],
    channels: { toast: true, drawer: true, browserPush: false, webhook: false },
  },
];

const VALID_SOUNDS = new Set<SoundPreset>(['none', 'chime', 'bell', 'ping']);
const VALID_PRIORITIES = new Set<NotificationPriority>(['low', 'normal', 'high', 'urgent']);
const VALID_ROLES = new Set<NotificationTargetRole>(['owner', 'manager', 'admin', 'warehouse', 'kasir', 'barista', 'runner', 'customer']);
const VALID_EVENT_KEYS = new Set<NotificationEventKey>(
  DEFAULT_NOTIFICATION_TEMPLATES.map((t) => t.eventKey)
);

export function renderNotificationTemplate(
  template: string,
  vars: Record<string, string | number | undefined>
): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const val = vars[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

function isSafeWebhookUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface NotificationStoreHandle {
  emitEvent: (
    eventKey: NotificationEventKey,
    vars: Record<string, string | number | undefined>,
    opts?: { orderId?: string; isTest?: boolean; overrideRoles?: NotificationTargetRole[] }
  ) => Promise<RenderedNotificationEvent | null>;
  registerRoutes: (app: Express) => void;
}

export function createNotificationStore(
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean
): NotificationStoreHandle {
  const CONFIG_FILE = path.resolve(rootDir, 'data', 'notification-settings.json');
  const HISTORY_FILE = path.resolve(rootDir, 'data', 'notification-history.json');

  async function readConfig(): Promise<NotificationConfigStore> {
    const raw = await readJsonSafe<Partial<NotificationConfigStore> | null>(CONFIG_FILE, null);
    if (!raw || !Array.isArray(raw.templates) || raw.templates.length === 0) {
      return {
        templates: DEFAULT_NOTIFICATION_TEMPLATES,
        updatedAt: 0,
        updatedBy: 'default',
      };
    }
    const byKey = new Map<NotificationEventKey, NotificationTemplate>();
    for (const def of DEFAULT_NOTIFICATION_TEMPLATES) {
      byKey.set(def.eventKey, def);
    }
    for (const item of raw.templates) {
      if (item && VALID_EVENT_KEYS.has(item.eventKey)) {
        const def = byKey.get(item.eventKey)!;
        byKey.set(item.eventKey, {
          ...def,
          ...item,
          channels: { ...def.channels, ...(item.channels || {}) },
        });
      }
    }
    return {
      templates: Array.from(byKey.values()),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
      updatedBy: String(raw.updatedBy || 'default'),
    };
  }

  async function readHistory(): Promise<RenderedNotificationEvent[]> {
    const list = await readJsonSafe<RenderedNotificationEvent[]>(HISTORY_FILE, []);
    return Array.isArray(list) ? list : [];
  }

  async function emitEvent(
    eventKey: NotificationEventKey,
    vars: Record<string, string | number | undefined>,
    opts?: { orderId?: string; isTest?: boolean; overrideRoles?: NotificationTargetRole[] }
  ): Promise<RenderedNotificationEvent | null> {
    const cfg = await readConfig();
    const tpl = cfg.templates.find((t) => t.eventKey === eventKey);
    if (!tpl || (!tpl.enabled && !opts?.isTest)) return null;

    const event: RenderedNotificationEvent = {
      id: `ntf-${crypto.randomBytes(5).toString('hex')}`,
      eventKey,
      title: renderNotificationTemplate(tpl.titleTemplate, vars).slice(0, 120),
      body: renderNotificationTemplate(tpl.bodyTemplate, vars).slice(0, 280),
      soundPreset: tpl.soundPreset,
      volume: Math.max(0, Math.min(100, Number(tpl.volume) || 0)),
      priority: tpl.priority,
      targetRoles: opts?.overrideRoles || tpl.targetRoles,
      channels: tpl.channels,
      orderId: opts?.orderId,
      isTest: Boolean(opts?.isTest),
      createdAt: Date.now(),
    };

    const history = await readHistory();
    await writeJsonAtomic(HISTORY_FILE, [event, ...history].slice(0, 80));

    broadcastLiveEvent('notifications:event', { event });

    // Optional server-side webhook (env var only — never user-supplied arbitrary URL)
    const webhookUrl = (process.env.NOTIFICATION_WEBHOOK_URL || '').trim();
    if (tpl.channels.webhook && isSafeWebhookUrl(webhookUrl)) {
      void fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      }).catch(() => {
        // non-fatal webhook delivery failure
      });
    }

    return event;
  }

  function sanitizeTemplateInput(raw: unknown): NotificationTemplate | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const eventKey = String(obj.eventKey || '') as NotificationEventKey;
    if (!VALID_EVENT_KEYS.has(eventKey)) return null;
    const def = DEFAULT_NOTIFICATION_TEMPLATES.find((d) => d.eventKey === eventKey)!;
    const soundPreset = VALID_SOUNDS.has(obj.soundPreset as SoundPreset)
      ? (obj.soundPreset as SoundPreset)
      : def.soundPreset;
    const priority = VALID_PRIORITIES.has(obj.priority as NotificationPriority)
      ? (obj.priority as NotificationPriority)
      : def.priority;
    const targetRoles = Array.isArray(obj.targetRoles)
      ? obj.targetRoles.filter((r): r is NotificationTargetRole => VALID_ROLES.has(r as NotificationTargetRole))
      : def.targetRoles;
    const ch = (obj.channels && typeof obj.channels === 'object' ? obj.channels : {}) as Record<string, unknown>;

    return {
      eventKey,
      label: String(obj.label || def.label).trim().slice(0, 80),
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
      titleTemplate: String(obj.titleTemplate ?? def.titleTemplate).trim().slice(0, 120),
      bodyTemplate: String(obj.bodyTemplate ?? def.bodyTemplate).trim().slice(0, 260),
      soundPreset,
      volume: Math.max(0, Math.min(100, Math.round(Number(obj.volume ?? def.volume)))),
      priority,
      targetRoles: targetRoles.length > 0 ? targetRoles : def.targetRoles,
      channels: {
        toast: typeof ch.toast === 'boolean' ? ch.toast : def.channels.toast,
        drawer: typeof ch.drawer === 'boolean' ? ch.drawer : def.channels.drawer,
        browserPush: typeof ch.browserPush === 'boolean' ? ch.browserPush : def.channels.browserPush,
        webhook: typeof ch.webhook === 'boolean' ? ch.webhook : def.channels.webhook,
      },
    };
  }

  function registerRoutes(app: Express): void {
    // Public/Member gets customer-targeted templates; staff gets full registry
    app.get('/api/notifications/config', async (req: Request, res: Response) => {
      const caller = await resolveStaffCaller(req);
      const cfg = await readConfig();
      if (caller) {
        res.json(cfg);
        return;
      }
      res.json({
        templates: cfg.templates.filter((t) => t.targetRoles.includes('customer')),
        updatedAt: cfg.updatedAt,
      });
    });

    app.put('/api/notifications/config', async (req: Request, res: Response) => {
      if (!verifyStaffCsrf(req)) {
        res.status(403).json({ error: 'Permintaan tidak valid.' });
        return;
      }
      const caller = await resolveStaffCaller(req);
      if (!caller) {
        res.status(401).json({ error: 'Login staf diperlukan untuk mengubah pengaturan notifikasi.' });
        return;
      }
      if (caller.role !== 'owner' && caller.role !== 'manager') {
        res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengubah template notifikasi.' });
        return;
      }
      const list = req.body?.templates;
      if (!Array.isArray(list)) {
        res.status(400).json({ error: 'Format templates harus berupa array.' });
        return;
      }
      const sanitized = list
        .map(sanitizeTemplateInput)
        .filter((item): item is NotificationTemplate => item !== null);
      if (sanitized.length === 0) {
        res.status(400).json({ error: 'Tidak ada template notifikasi yang valid.' });
        return;
      }

      const next: NotificationConfigStore = {
        templates: sanitized,
        updatedAt: Date.now(),
        updatedBy: caller.account?.name || caller.email || 'Admin',
      };
      await writeJsonAtomic(CONFIG_FILE, next);
      broadcastLiveEvent('notifications:updated', { updatedAt: next.updatedAt });
      res.json(next);
    });

    app.post('/api/notifications/test', async (req: Request, res: Response) => {
      if (!verifyStaffCsrf(req)) {
        res.status(403).json({ error: 'Permintaan tidak valid.' });
        return;
      }
      const caller = await resolveStaffCaller(req);
      if (!caller) {
        res.status(401).json({ error: 'Login staf diperlukan untuk mengirim notifikasi uji.' });
        return;
      }
      const eventKey = String(req.body?.eventKey || 'order:ready') as NotificationEventKey;
      if (!VALID_EVENT_KEYS.has(eventKey)) {
        res.status(400).json({ error: 'Jenis event notifikasi tidak dikenal.' });
        return;
      }
      const event = await emitEvent(
        eventKey,
        {
          orderCode: 'KJ-TEST',
          table: 'Meja 04',
          eta: '5 menit',
          points: 12,
          customerName: 'Tamu Uji',
          staffName: caller.account?.name || 'Tim Koji',
          message: 'Ini adalah simulasi notifikasi real-time KOJI SPACE.',
        },
        { isTest: true }
      );
      res.json({ ok: true, event });
    });

    app.get('/api/notifications/history', async (req: Request, res: Response) => {
      const caller = await resolveStaffCaller(req);
      if (!caller) {
        res.status(401).json({ error: 'Login staf diperlukan untuk melihat riwayat notifikasi.' });
        return;
      }
      const history = await readHistory();
      res.json({ history: history.slice(0, 50) });
    });
  }

  return { emitEvent, registerRoutes };
}
