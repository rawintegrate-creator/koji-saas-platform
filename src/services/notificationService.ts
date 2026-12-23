export type SoundPreset = 'none' | 'chime' | 'bell' | 'ping';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';
export type NotificationTargetRole = 'owner' | 'manager' | 'admin' | 'warehouse' | 'kasir' | 'barista' | 'runner' | 'customer';

export interface NotificationTemplate {
  eventKey: string;
  label: string;
  enabled: boolean;
  titleTemplate: string;
  bodyTemplate: string;
  soundPreset: SoundPreset;
  volume: number;
  priority: NotificationPriority;
  targetRoles: NotificationTargetRole[];
  channels: {
    toast: boolean;
    drawer: boolean;
    browserPush: boolean;
    webhook: boolean;
  };
}

export interface RenderedNotificationEvent {
  id: string;
  eventKey: string;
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

const MUTE_KEY_PREFIX = 'koji_notif_muted_';

export function getUserNotifMuted(scope: 'staff' | 'member'): boolean {
  try {
    return window.localStorage.getItem(`${MUTE_KEY_PREFIX}${scope}`) === '1';
  } catch {
    return false;
  }
}

export function setUserNotifMuted(scope: 'staff' | 'member', muted: boolean): void {
  try {
    window.localStorage.setItem(`${MUTE_KEY_PREFIX}${scope}`, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function playNotificationSound(preset: SoundPreset, volumePct = 70): void {
  if (preset === 'none' || volumePct <= 0) return;
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    const vol = Math.max(0.02, Math.min(0.45, (volumePct / 100) * 0.35));
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.connect(gain);

    if (preset === 'bell') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    } else if (preset === 'chime') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    }

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.45);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // autoplay may block before user gesture
  }
}

export async function triggerBrowserPush(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore sandbox restriction
    }
  }
}

export async function fetchNotificationConfig(bearerToken?: string | null): Promise<{
  templates: NotificationTemplate[];
  updatedAt: number;
  updatedBy?: string;
}> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const resp = await fetch('/api/notifications/config', {
    credentials: 'include',
    headers,
  });
  if (!resp.ok) throw new Error('Gagal memuat pengaturan notifikasi.');
  return (await resp.json()) as {
    templates: NotificationTemplate[];
    updatedAt: number;
    updatedBy?: string;
  };
}

export async function saveNotificationConfig(
  templates: NotificationTemplate[],
  bearerToken?: string | null
): Promise<{ templates: NotificationTemplate[]; updatedAt: number; updatedBy: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const resp = await fetch('/api/notifications/config', {
    method: 'PUT',
    credentials: 'include',
    headers,
    body: JSON.stringify({ templates }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    templates?: NotificationTemplate[];
    updatedAt?: number;
    updatedBy?: string;
    error?: string;
  };
  if (!resp.ok || !data.templates) {
    throw new Error(data.error || 'Gagal menyimpan template notifikasi.');
  }
  return {
    templates: data.templates,
    updatedAt: data.updatedAt || Date.now(),
    updatedBy: data.updatedBy || 'Admin',
  };
}

export async function sendTestNotification(
  eventKey: string,
  bearerToken?: string | null
): Promise<RenderedNotificationEvent | null> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const resp = await fetch('/api/notifications/test', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ eventKey }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    event?: RenderedNotificationEvent;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal mengirim notifikasi uji.');
  }
  return data.event || null;
}
