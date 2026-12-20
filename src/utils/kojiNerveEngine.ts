import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getFirestoreTimestampMs,
  type AttendanceRecord,
  type KojiOrder,
  type StaffRole,
  type StoreConfig,
  type WarehouseItem,
} from '../data/kojiOpsData';
import type { TableServiceRequest } from '../data/kojiGrowthData';

export type NerveCategory = 'orders' | 'hospitality' | 'inventory' | 'finance' | 'staff';
export type NervePriority = 'critical' | 'high' | 'normal';
export type NerveSoundPreset = 'chime' | 'bell' | 'soft' | 'none';
export type NerveActionKind = 'order' | 'service' | 'table' | 'stock' | 'staff' | 'finance';

export const NERVE_PRIORITY_LABEL: Record<NervePriority, string> = {
  critical: 'Kritis',
  high: 'Penting',
  normal: 'Normal',
};

export const NERVE_CATEGORY_LABEL: Record<NerveCategory, string> = {
  orders: 'Pesanan',
  hospitality: 'Hospitality',
  inventory: 'Stok',
  finance: 'Keuangan',
  staff: 'Staf',
};

export const NERVE_SOUND_PRESETS: Array<{
  id: NerveSoundPreset;
  label: string;
  description: string;
}> = [
  { id: 'chime', label: 'Chime Bar', description: 'Nada dual hangat seperti bel barista.' },
  { id: 'bell', label: 'Service Bell', description: 'Nada tinggi tajam untuk meja & POS ramai.' },
  { id: 'soft', label: 'Soft Pulse', description: 'Bunyi lembut untuk ruangan tenang.' },
  { id: 'none', label: 'Hening', description: 'Nonaktifkan bunyi tanpa mematikan notifikasi visual.' },
];

export interface NerveEvent {
  id: string;
  category: NerveCategory;
  priority: NervePriority;
  title: string;
  detail: string;
  atMs: number;
  actionLabel: string;
  actionKind: NerveActionKind;
  orderId?: string;
  requestId?: string;
  tableCode?: string;
}

export function dateKeyOf(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function orderTableCode(tableOrAddress: string): string {
  const raw = String(tableOrAddress || '').trim().toUpperCase();
  if (!raw) return '';
  const cleaned = raw.replace(/^MEJA\s+/i, '');
  const match = cleaned.match(/^([A-Z0-9_-]+)/);
  return match ? match[1] : '';
}

export function ordersForTable(
  orders: KojiOrder[],
  tableCode: string,
  options?: { includeClosed?: boolean }
): KojiOrder[] {
  const norm = String(tableCode || '').trim().toUpperCase();
  if (!norm) return [];
  return orders.filter((o) => {
    if (!options?.includeClosed && (o.status === 'completed' || o.status === 'cancelled')) {
      return false;
    }
    const parsed = orderTableCode(o.tableOrAddress);
    return parsed === norm || o.tableOrAddress.toUpperCase().includes(norm);
  });
}

export function deriveNerveEvents(params: {
  orders: KojiOrder[];
  serviceRequests: TableServiceRequest[];
  warehouseItems: WarehouseItem[];
  attendance: AttendanceRecord[];
  storeConfig: StoreConfig;
  nowMs?: number;
}): NerveEvent[] {
  const nowMs = params.nowMs || Date.now();
  const events: NerveEvent[] = [];

  for (const req of params.serviceRequests) {
    if (req.status === 'completed' || req.status === 'cancelled') continue;
    const atMs = getFirestoreTimestampMs(req.createdAt) || nowMs;
    const waitMin = Math.floor((nowMs - atMs) / 60000);
    events.push({
      id: `srv-${req.id}`,
      category: 'hospitality',
      priority: req.requestType === 'bill' || waitMin >= 5 ? 'critical' : 'high',
      title: `Meja ${req.tableCode || '-'} · ${req.label}`,
      detail: `${req.customerName}${req.note ? ` — "${req.note}"` : ''}`,
      atMs,
      actionLabel: 'Tangani Meja',
      actionKind: 'service',
      requestId: req.id,
      tableCode: req.tableCode,
    });
  }

  for (const ord of params.orders) {
    if (ord.status === 'completed' || ord.status === 'cancelled') continue;
    const atMs = getFirestoreTimestampMs(ord.createdAt) || nowMs;
    const ageMin = Math.floor((nowMs - atMs) / 60000);
    const tbl = orderTableCode(ord.tableOrAddress);

    if (!ord.posConfirmed && ord.status === 'pending') {
      events.push({
        id: `ord-pos-${ord.id}`,
        category: 'orders',
        priority: ageMin >= 4 ? 'critical' : 'high',
        title: `Order Baru ${ord.orderNumber} (${ord.orderChannel})`,
        detail: `${ord.customerName} · ${ord.items.length} item · menunggu konfirmasi POS`,
        atMs,
        actionLabel: 'Buka Antrean POS',
        actionKind: 'order',
        orderId: ord.id,
        tableCode: tbl || undefined,
      });
    } else if (ageMin >= 15) {
      events.push({
        id: `ord-sla-${ord.id}`,
        category: 'orders',
        priority: 'critical',
        title: `SLA Order Terlambat ${ord.orderNumber}`,
        detail: `${ord.customerName} menunggu ${ageMin} menit di status ${ord.status.toUpperCase()}`,
        atMs,
        actionLabel: 'Periksa Order',
        actionKind: 'order',
        orderId: ord.id,
        tableCode: tbl || undefined,
      });
    }
  }

  for (const wh of params.warehouseItems) {
    if (wh.currentStock <= wh.minStock) {
      events.push({
        id: `wh-low-${wh.id}`,
        category: 'inventory',
        priority: wh.currentStock <= 0 ? 'critical' : 'high',
        title: `Stok Menipis: ${wh.name}`,
        detail: `Sisa ${wh.currentStock} ${wh.unit} (batas min. ${wh.minStock} ${wh.unit})`,
        atMs: getFirestoreTimestampMs(wh.updatedAt) || nowMs,
        actionLabel: 'Cek Gudang',
        actionKind: 'stock',
      });
    }
  }

  const todayKey = dateKeyOf(nowMs);
  for (const att of params.attendance) {
    if (att.dateKey === todayKey && !att.withinRadius) {
      events.push({
        id: `att-${att.id}`,
        category: 'staff',
        priority: 'normal',
        title: `Absensi Luar Radius: ${att.staffName}`,
        detail: `${att.type === 'clock_in' ? 'Clock-In' : 'Clock-Out'} berjarak ${att.distanceMeters}m dari outlet`,
        atMs: getFirestoreTimestampMs(att.createdAt) || nowMs,
        actionLabel: 'Lihat Absensi',
        actionKind: 'staff',
      });
    }
  }

  return events.sort((a, b) => b.atMs - a.atMs);
}

function playTonePreset(preset: NerveSoundPreset, volume: number) {
  if (preset === 'none' || volume <= 0 || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = preset === 'bell' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(
      preset === 'bell' ? 880 : preset === 'soft' ? 440 : 660,
      ctx.currentTime
    );
    gain.gain.setValueAtTime(Math.max(0.02, Math.min(0.4, volume * 0.25)), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // ignore audio restriction errors
  }
}

export function useNerveCenter(params: {
  orders: KojiOrder[];
  serviceRequests: TableServiceRequest[];
  warehouseItems: WarehouseItem[];
  attendance: AttendanceRecord[];
  storeConfig: StoreConfig;
  role: StaffRole;
  enabled: boolean;
}) {
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.6);
  const [soundPreset, setSoundPreset] = useState<NerveSoundPreset>('chime');
  const [desktopEnabled, setDesktopEnabled] = useState(false);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!params.enabled) return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [params.enabled]);

  const events = useMemo(() => {
    if (!params.enabled) return [];
    return deriveNerveEvents({
      orders: params.orders,
      serviceRequests: params.serviceRequests,
      warehouseItems: params.warehouseItems,
      attendance: params.attendance,
      storeConfig: params.storeConfig,
      nowMs,
    });
  }, [
    params.enabled,
    params.orders,
    params.serviceRequests,
    params.warehouseItems,
    params.attendance,
    params.storeConfig,
    nowMs,
  ]);

  useEffect(() => {
    if (!params.enabled) return;
    const nextIds = new Set(events.map((e) => e.id));
    let hasNewCritical = false;
    for (const ev of events) {
      if (!prevIdsRef.current.has(ev.id) && ev.priority !== 'normal') {
        hasNewCritical = true;
        break;
      }
    }
    if (prevIdsRef.current.size > 0 && hasNewCritical && !muted) {
      playTonePreset(soundPreset, volume);
    }
    prevIdsRef.current = nextIds;
  }, [events, params.enabled, muted, soundPreset, volume]);

  const isRead = useCallback((id: string) => Boolean(readIds[id]), [readIds]);
  const markRead = useCallback((id: string) => {
    setReadIds((prev) => ({ ...prev, [id]: true }));
  }, []);
  const markAllRead = useCallback(() => {
    setReadIds((prev) => {
      const next = { ...prev };
      for (const e of events) next[e.id] = true;
      return next;
    });
  }, [events]);

  const unreadCount = useMemo(
    () => events.filter((e) => !readIds[e.id]).length,
    [events, readIds]
  );

  const toggleDesktop = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      setDesktopPermission(perm);
      setDesktopEnabled(perm === 'granted');
    } else if (Notification.permission === 'granted') {
      setDesktopEnabled((v) => !v);
    }
  }, []);

  const soundTest = useCallback(() => {
    playTonePreset(soundPreset, volume);
  }, [soundPreset, volume]);

  return {
    events,
    unreadCount,
    isRead,
    markRead,
    markAllRead,
    muted,
    setMuted,
    volume,
    setVolume,
    soundPreset,
    setSoundPreset,
    desktopEnabled,
    desktopPermission,
    toggleDesktop,
    soundTest,
  };
}
