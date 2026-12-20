import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Boxes,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Clock,
  Coffee,
  CupSoda,
  HandPlatter,
  Layers,
  MapPin,
  MonitorSpeaker,
  Package,
  Plus,
  QrCode,
  Signal,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  AttendanceRecord,
  InventoryLog,
  KojiOrder,
  KojiProduct,
  QrTable,
  StaffRole,
  StoreConfig,
  WarehouseItem,
  formatIDR,
  getFirestoreTimestampMs,
} from '../data/kojiData';
import type { TableServiceRequest } from '../data/kojiGrowthData';
import { serviceRequestDetail } from '../utils/tableServiceDetail';
import {
  NERVE_CATEGORY_LABEL,
  NERVE_PRIORITY_LABEL,
  NERVE_SOUND_PRESETS,
  NerveCategory,
  NerveEvent,
  NervePriority,
  NerveSoundPreset,
  deriveNerveEvents,
  dateKeyOf,
  ordersForTable,
} from '../utils/kojiNerveEngine';
import { formatKojiDateTime } from '../data/kojiData';

// ===========================================================================
// Shared vocabulary
// ===========================================================================

export type TableStatus =
  | 'available'
  | 'order_active'
  | 'awaiting_service'
  | 'bill_requested'
  | 'cleaning'
  | 'out_of_service'
  | 'order_delayed';

export const TABLE_STATUS_META: Record<
  TableStatus,
  { label: string; Icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  available: { label: 'Tersedia', Icon: CheckCircle2, tone: 'cc-tone-green' },
  order_active: { label: 'Order Aktif', Icon: ClipboardList, tone: 'cc-tone-orange' },
  awaiting_service: { label: 'Menunggu Layanan', Icon: HandPlatter, tone: 'cc-tone-sky' },
  bill_requested: { label: 'Minta Bill', Icon: Signal, tone: 'cc-tone-sky' },
  cleaning: { label: 'Dibersihkan', Icon: Sparkles, tone: 'cc-tone-neutral' },
  out_of_service: { label: 'Tidak Aktif', Icon: XCircle, tone: 'cc-tone-red' },
  order_delayed: { label: 'Order Terlambat', Icon: AlertTriangle, tone: 'cc-tone-red' },
};

export const SERVICE_PHASE_META: Record<
  TableServiceRequest['status'],
  { label: string; tone: string }
> = {
  pending: { label: 'BARU', tone: 'cc-tone-orange' },
  acknowledged: { label: 'DITERIMA', tone: 'cc-tone-sky' },
  in_progress: { label: 'DIKERJAKAN', tone: 'cc-tone-sky' },
  completed: { label: 'SELESAI', tone: 'cc-tone-green' },
  cancelled: { label: 'BATAL', tone: 'cc-tone-neutral' },
};

/** Indonesian labels for order states inside the Command Center. */
const ORDER_STATUS_LABEL: Record<KojiOrder['status'], string> = {
  pending: 'Baru',
  preparing: 'Disiapkan',
  ready: 'Siap',
  completed: 'Selesai',
  cancelled: 'Batal',
};

export function tableCapacity(table: QrTable): number {
  return table.capacity && table.capacity > 0 ? table.capacity : 2;
}

export function tableShape(table: QrTable): 'bar' | 'round' | 'long' | 'square' {
  const text = `${table.label} ${table.tableCode}`.toLowerCase();
  if (/bar|counter|co-?working/.test(text)) return 'bar';
  if (/round|bundar/.test(text)) return 'round';
  if (/long|panjang|komunal/.test(text)) return 'long';
  if (tableCapacity(table) >= 6) return 'long';
  return 'square';
}

export interface LiveTable {
  table: QrTable;
  code: string;
  status: TableStatus;
  orders: KojiOrder[];
  /** Every order ever recorded for this table, terminal ones included, newest first. */
  history: KojiOrder[];
  requests: TableServiceRequest[];
  value: number;
  sinceMs: number;
  lastActivityMs: number;
  delayed: boolean;
  staffName: string;
  orderCode: string;
  paymentLabel: string;
}

function statusForTable(
  table: QrTable,
  tableOrders: KojiOrder[],
  activeRequests: TableServiceRequest[],
  nowMs: number
): TableStatus {
  if (!table.active) return 'out_of_service';
  // Cleaning and bill are real request types now, not note-parsing heuristics.
  // The note fallback stays so staff-raised and legacy guest requests written
  // before the types existed still land on the right status.
  const cleaning = activeRequests.some(
    (r) => r.requestType === 'cleaning' || /clean/i.test(r.note || '')
  );
  if (cleaning) return 'cleaning';
  const needsBill = activeRequests.some(
    (r) => r.requestType === 'bill' || /bill|tagih/i.test(`${r.note || ''} ${r.label || ''}`)
  );
  if (needsBill) return 'bill_requested';
  if (activeRequests.length > 0) return 'awaiting_service';
  if (tableOrders.length > 0) {
    const delayed = tableOrders.some((o) => {
      const ms = getFirestoreTimestampMs(o.createdAt);
      return o.status !== 'completed' && ms > 0 && nowMs - ms > 20 * 60000;
    });
    return delayed ? 'order_delayed' : 'order_active';
  }
  return 'available';
}

export function buildLiveTables(params: {
  qrTables: QrTable[];
  orders: KojiOrder[];
  serviceRequests: TableServiceRequest[];
  nowMs: number;
}): LiveTable[] {
  const { qrTables, orders, serviceRequests, nowMs } = params;
  return qrTables.map((table) => {
    const code = table.tableCode;
    const tableOrders = ordersForTable(orders, code);
    const tableHistory = ordersForTable(orders, code, { includeClosed: true });
    const requestsForTable = serviceRequests.filter(
      (r) => r.tableCode === code && (r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress')
    );
    const status = statusForTable(table, tableOrders, requestsForTable, nowMs);
    const firstCreated = tableOrders.reduce(
      (min, o) => {
        const ms = getFirestoreTimestampMs(o.createdAt);
        return ms > 0 && (min === 0 || ms < min) ? ms : min;
      },
      0
    );
    const lastActivity = tableOrders.reduce((max, o) => {
      const ms = Math.max(
        getFirestoreTimestampMs(o.createdAt),
        getFirestoreTimestampMs(o.updatedAt)
      );
      return ms > max ? ms : max;
    }, firstCreated);
    const latest = tableOrders[0];
    return {
      table,
      code,
      status,
      orders: tableOrders,
      history: tableHistory,
      requests: requestsForTable,
      value: tableOrders.reduce((s, o) => s + (o.total || 0), 0),
      sinceMs: firstCreated,
      lastActivityMs: lastActivity || firstCreated,
      delayed: status === 'order_delayed',
      staffName: latest?.posConfirmedBy ? String(latest.posConfirmedBy) : latest?.customerName || '',
      orderCode: tableOrders.map((o) => o.orderNumber).join(' · '),
      paymentLabel:
        tableOrders.length === 0
          ? '—'
          : tableOrders.every((o) => o.paymentStatus === 'paid')
          ? 'Lunas'
          : tableOrders.some((o) => o.paymentStatus === 'waiting_payment')
          ? 'Menunggu pembayaran'
          : 'Belum bayar',
    };
  });
}

// ===========================================================================
// Small primitives
// ===========================================================================

function Delta({ value, suffix = '' }: { value: number; suffix?: string }) {
  const up = value >= 0;
  return (
    <span className={`cc-delta ${up ? 'is-up' : 'is-down'}`}>
      <TrendingUp className={`h-3 w-3 ${up ? '' : 'rotate-180'}`} />
      {up ? '+' : ''}
      {value}
      {suffix}
    </span>
  );
}

export function CommandKpiTile({
  Icon,
  label,
  value,
  hint,
  accent = 'green',
  onClick,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: React.ReactNode;
  accent?: 'green' | 'orange' | 'red' | 'sky';
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`cc-kpi cc-kpi-${accent} ${onClick ? 'is-clickable' : ''}`}
    >
      <span className="cc-kpi-icon">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="cc-kpi-body">
        <span className="cc-kpi-label">{label}</span>
        <span className="cc-kpi-value tabular-nums">{value}</span>
        {hint ? <span className="cc-kpi-hint">{hint}</span> : null}
      </span>
      {onClick ? <ChevronRight className="cc-kpi-chev h-4 w-4" /> : null}
    </Tag>
  );
}

function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="cc-empty">
      <Layers className="h-6 w-6 opacity-40" />
      <div className="cc-empty-title">{title}</div>
      {hint ? <div className="cc-empty-hint">{hint}</div> : null}
    </div>
  );
}

// ===========================================================================
// 1. FLOOR MAPPER
// ===========================================================================

export interface FloorMapperProps {
  liveTables: LiveTable[];
  areas: string[];
  selectedCode: string | null;
  onSelect: (code: string) => void;
  onOpenTableAdmin: () => void;
}

export function FloorMapper({ liveTables, areas, selectedCode, onSelect, onOpenTableAdmin }: FloorMapperProps) {
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const visible = useMemo(
    () => liveTables.filter((t) => areaFilter === 'all' || t.table.area === areaFilter),
    [liveTables, areaFilter]
  );

  const counts = useMemo(() => {
    const map = new Map<TableStatus, number>();
    for (const t of liveTables) map.set(t.status, (map.get(t.status) || 0) + 1);
    return map;
  }, [liveTables]);

  return (
    <section className="cc-panel cc-floor">
      <header className="cc-panel-head">
        <div>
          <h2 className="cc-panel-title">Koji Floor Mapper</h2>
          <p className="cc-panel-sub">
            {liveTables.filter((t) => t.status !== 'available' && t.status !== 'out_of_service').length} meja aktif
            {' · '}
            {liveTables.length} meja terdaftar dari QR Meja
          </p>
        </div>
        <div className="cc-chips">
          <button
            type="button"
            className={`cc-chip ${areaFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setAreaFilter('all')}
          >
            Semua Area
          </button>
          {areas.map((area) => (
            <button
              key={area}
              type="button"
              className={`cc-chip ${areaFilter === area ? 'is-active' : ''}`}
              onClick={() => setAreaFilter(area)}
            >
              {area}
            </button>
          ))}
          <button type="button" className="cc-chip cc-chip-ghost" onClick={onOpenTableAdmin}>
            <QrCode className="h-3.5 w-3.5" /> Kelola Meja
          </button>
        </div>
      </header>

      <div className="cc-floor-canvas">
        <div className="cc-floor-plan">
          <div className="cc-floor-plan-lines" aria-hidden="true" />
          <div className="cc-floor-zone cc-zone-indoor">INDOOR</div>
          <div className="cc-floor-zone cc-zone-outdoor">OUTDOOR</div>
          <div className="cc-floor-zone cc-zone-bar">BAR &amp; COUNTER</div>

          {visible.map((live) => {
            const meta = TABLE_STATUS_META[live.status];
            const shape = tableShape(live.table);
            const isSelected = selectedCode === live.code;
            return (
              <button
                key={live.table.id}
                type="button"
                onClick={() => onSelect(live.code)}
                aria-pressed={isSelected}
                className={[
                  'cc-table',
                  `cc-table-${shape}`,
                  meta.tone,
                  isSelected ? 'is-selected' : '',
                  live.delayed ? 'is-pulsing' : '',
                ].join(' ')}
                title={`Meja ${live.code} · ${meta.label} · ${live.table.area}`}
              >
                <span className="cc-table-code">{live.code}</span>
                <meta.Icon className="cc-table-icon h-3 w-3" />
                <span className="cc-table-status">{meta.label}</span>
              </button>
            );
          })}
          {visible.length === 0 ? (
            <div className="cc-floor-empty">
              Tidak ada meja di area ini. Tambahkan lewat QR Meja &amp; Cetak.
            </div>
          ) : null}
        </div>

        <aside className="cc-floor-legend">
          <div className="cc-legend-title">Status Meja</div>
          {(Object.keys(TABLE_STATUS_META) as TableStatus[])
            .filter((s) => (counts.get(s) || 0) > 0)
            .map((status) => {
              const meta = TABLE_STATUS_META[status];
              return (
                <div key={status} className="cc-legend-row">
                  <span className={`cc-legend-dot ${meta.tone}`} />
                  <meta.Icon className="h-3.5 w-3.5 opacity-70" />
                  <span className="cc-legend-label">{meta.label}</span>
                  <span className="cc-legend-count tabular-nums">{counts.get(status)}</span>
                </div>
              );
            })}
          {counts.size === 0 ? <div className="cc-legend-note">Belum ada meja aktif.</div> : null}
          <div className="cc-legend-note">
            Warna tidak pernah jadi satu-satunya penanda: setiap meja membawa label dan ikon.
          </div>
        </aside>
      </div>
    </section>
  );
}

// ===========================================================================
// 2. TABLE DETAIL DRAWER
// ===========================================================================

export interface TableDetailProps {
  live: LiveTable | null;
  onClose: () => void;
  onViewOrder: (order: KojiOrder) => void;
  onRequestCleaning: (table: QrTable) => void;
  onMarkAvailable: (table: QrTable) => void;
  onMoveTable: (table: QrTable) => void;
  onAssignStaff: (table: QrTable) => void;
  /** Opens the POS console with this table preselected (spec §2C "Add Order"). */
  onAddOrder: (table: QrTable) => void;
  onOpenServiceDesk: (requestId: string) => void;
  canMove: boolean;
  staffOptions: string[];
}

export function TableDetailDrawer({
  live,
  onClose,
  onViewOrder,
  onRequestCleaning,
  onMarkAvailable,
  onMoveTable,
  onAssignStaff,
  onAddOrder,
  onOpenServiceDesk,
  canMove,
  staffOptions,
}: TableDetailProps) {
  if (!live) return null;
  const meta = TABLE_STATUS_META[live.status];
  const elapsedMin = live.sinceMs ? Math.max(0, Math.floor((Date.now() - live.sinceMs) / 60000)) : 0;
  const primaryOrder = live.orders[0] || null;

  return (
    <div className="cc-drawer-layer" role="dialog" aria-label={`Detail Meja ${live.code}`}>
      <button type="button" className="cc-scrim" aria-label="Tutup detail meja" onClick={onClose} />
      <aside className="cc-drawer">
        <header className="cc-drawer-head">
          <div>
            <div className="cc-drawer-kicker">
              <span className={`cc-status-pill ${meta.tone}`}>
                <meta.Icon className="h-3 w-3" />
                {meta.label.toUpperCase()}
              </span>
              <span className="cc-mono opacity-55">{live.table.area}</span>
            </div>
            <h2 className="cc-drawer-title">Meja {live.code}</h2>
          </div>
          <button type="button" className="cc-icon-btn" onClick={onClose} aria-label="Tutup">
            <XCircle className="h-5 w-5" />
          </button>
        </header>

        <div className="cc-drawer-body">
          <dl className="cc-facts">
            <div>
              <dt>Kapasitas</dt>
              <dd>{tableCapacity(live.table)} orang</dd>
            </div>
            <div>
              <dt>Durasi</dt>
              <dd>{elapsedMin > 0 ? `${elapsedMin} menit` : '—'}</dd>
            </div>
            <div>
              <dt>Status Bayar</dt>
              <dd>{live.paymentLabel}</dd>
            </div>
            <div>
              <dt>Server</dt>
              <dd>{live.staffName || 'Belum ditugaskan'}</dd>
            </div>
          </dl>

          {primaryOrder ? (
            <div className="cc-block">
              <div className="cc-block-head">
                <span className="cc-block-title">
                  <ClipboardList className="h-3.5 w-3.5" /> Order Aktif
                </span>
                <span className="cc-mono">{primaryOrder.orderNumber}</span>
              </div>
              <ul className="cc-item-list">
                {primaryOrder.items.slice(0, 6).map((it) => (
                  <li key={`${primaryOrder.id}-${it.productId}-${it.name}`}>
                    <span className="cc-item-qty">{it.qty}×</span>
                    <span className="cc-item-name">{it.name}</span>
                    <span className="cc-item-price tabular-nums">{formatIDR(it.price * it.qty)}</span>
                  </li>
                ))}
              </ul>
              <div className="cc-block-foot">
                <span>{primaryOrder.orderChannel}</span>
                <strong className="tabular-nums">{formatIDR(live.value)}</strong>
              </div>
              {live.orders.length > 1 ? (
                <div className="cc-inline-note">
                  +{live.orders.length - 1} order lain aktif di meja ini ({live.orderCode}).
                </div>
              ) : null}
            </div>
          ) : (
            <div className="cc-block cc-block-muted">
              Belum ada order aktif di meja ini.
            </div>
          )}

          {live.requests.length > 0 ? (
            <div className="cc-block">
              <div className="cc-block-head">
                <span className="cc-block-title">
                  <HandPlatter className="h-3.5 w-3.5" /> Permintaan Layanan
                </span>
              </div>
              <ul className="cc-request-list">
                {live.requests.map((req) => {
                  const phase = SERVICE_PHASE_META[req.status];
                  const detail = serviceRequestDetail(req);
                  return (
                    <li key={req.id} className="cc-request-row">
                      <span className={`cc-status-pill ${phase.tone}`}>{phase.label}</span>
                      <span className="cc-request-label">{detail.title}</span>
                      <button type="button" className="cc-link" onClick={() => onOpenServiceDesk(req.id)}>
                        Buka
                      </button>
                      {detail.description ? (
                        <span className="cc-request-detail">{detail.description}</span>
                      ) : null}
                      {detail.note ? (
                        <span className="cc-request-note">Catatan tamu: {detail.note}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div className="cc-block">
            <div className="cc-block-head">
              <span className="cc-block-title">Riwayat Order</span>
              <span className="cc-mono opacity-55">
                {live.history.length > 0 ? `${live.history.length} order` : '—'}
              </span>
            </div>
            {live.history.length === 0 ? (
              <div className="cc-inline-note">Belum ada order yang pernah tercatat di meja ini.</div>
            ) : (
              <ul className="cc-history-list">
                {live.history.slice(0, 6).map((o) => {
                  const closed = o.status === 'completed' || o.status === 'cancelled';
                  return (
                    <li key={o.id}>
                      <span className="cc-mono">{o.orderNumber}</span>
                      <span className="cc-history-status">{ORDER_STATUS_LABEL[o.status]}</span>
                      <span className="cc-history-time tabular-nums">
                        {formatKojiDateTime(o.createdAt)}
                      </span>
                      <span className={`tabular-nums ${closed ? 'opacity-55' : 'opacity-100'}`}>
                        {formatIDR(o.total)}
                      </span>
                      <button type="button" className="cc-link" onClick={() => onViewOrder(o)}>
                        Buka
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {live.history.length > 6 ? (
              <div className="cc-inline-note">+{live.history.length - 6} order lain lebih lama.</div>
            ) : null}
            <div className="cc-block-foot">
              <span>Terakhir aktif</span>
              <span className="cc-mono">
                {live.lastActivityMs
                  ? formatKojiDateTime({ seconds: Math.floor(live.lastActivityMs / 1000), nanoseconds: 0 })
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        <footer className="cc-drawer-foot">
          {primaryOrder ? (
            <button type="button" className="cc-btn cc-btn-primary" onClick={() => onViewOrder(primaryOrder)}>
              Lihat Order
            </button>
          ) : null}
          <button type="button" className="cc-btn" onClick={() => onAddOrder(live.table)}>
            <Plus className="h-3.5 w-3.5" /> Tambah Order
          </button>
          {canMove && live.table.active ? (
            <button type="button" className="cc-btn" onClick={() => onMoveTable(live.table)}>
              Pindahkan Meja
            </button>
          ) : null}
          {live.table.active && staffOptions.length > 0 ? (
            <button type="button" className="cc-btn" onClick={() => onAssignStaff(live.table)}>
              Tugaskan Staf
            </button>
          ) : null}
          {live.orders.length > 0 ? (
            <button type="button" className="cc-btn" onClick={() => onRequestCleaning(live.table)}>
              Minta Cleaning
            </button>
          ) : live.table.active ? (
            <button type="button" className="cc-btn" onClick={() => onMarkAvailable(live.table)}>
              Tandai Tersedia
            </button>
          ) : null}
        </footer>
      </aside>
    </div>
  );
}

// ===========================================================================
// 3. NERVE CENTER
// ===========================================================================

export interface NervePanelProps {
  events: NerveEvent[];
  unreadCount: number;
  isRead: (id: string) => boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onAction: (event: NerveEvent) => void;
  compact?: boolean;
}

const NERVE_FILTERS: { id: 'all' | NerveCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'orders', label: 'Pesanan' },
  { id: 'hospitality', label: 'Hospitality' },
  { id: 'inventory', label: 'Stok' },
  { id: 'finance', label: 'Keuangan' },
  { id: 'staff', label: 'Staf' },
];

const NERVE_PRIORITY_FILTERS: { id: 'all' | NervePriority; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'critical', label: 'Kritis' },
  { id: 'high', label: 'Penting' },
  { id: 'normal', label: 'Normal' },
];

function NerveRow({
  event,
  unread,
  onMarkRead,
  onAction,
}: {
  event: NerveEvent;
  unread: boolean;
  onMarkRead: (id: string) => void;
  onAction: (e: NerveEvent) => void;
}) {
  const critical = event.priority === 'critical';
  return (
    <li className={['cc-nerve-row', unread ? 'is-unread' : '', critical ? 'is-critical' : ''].join(' ')}>
      <span className={`cc-nerve-icon cc-tone-${critical ? 'red' : event.priority === 'high' ? 'orange' : 'neutral'}`}>
        {critical ? (
          <AlertOctagon className="h-4 w-4" />
        ) : event.category === 'inventory' ? (
          <Boxes className="h-4 w-4" />
        ) : event.category === 'finance' ? (
          <CupSoda className="h-4 w-4" />
        ) : event.category === 'staff' ? (
          <Users className="h-4 w-4" />
        ) : event.category === 'hospitality' ? (
          <HandPlatter className="h-4 w-4" />
        ) : (
          <Coffee className="h-4 w-4" />
        )}
      </span>
      <div className="cc-nerve-main">
        <div className="cc-nerve-topline">
          <span className={`cc-priority cc-priority-${event.priority}`}>
            {NERVE_PRIORITY_LABEL[event.priority]}
          </span>
          <span className="cc-nerve-cat">{NERVE_CATEGORY_LABEL[event.category]}</span>
          <span className="cc-nerve-time">{formatKojiDateTime({ seconds: Math.floor(event.atMs / 1000), nanoseconds: 0 })}</span>
        </div>
        <div className="cc-nerve-title">{event.title}</div>
        <div className="cc-nerve-detail">{event.detail}</div>
      </div>
      <div className="cc-nerve-actions">
        <button type="button" className="cc-btn cc-btn-xs cc-btn-primary" onClick={() => onAction(event)}>
          {event.actionLabel}
        </button>
        {unread ? (
          <button type="button" className="cc-btn cc-btn-xs cc-btn-ghost" onClick={() => onMarkRead(event.id)}>
            <Check className="h-3 w-3" /> Dibaca
          </button>
        ) : (
          <span className="cc-read-flag">
            <Check className="h-3 w-3" /> dibaca
          </span>
        )}
      </div>
    </li>
  );
}

export function NervePanel({ events, unreadCount, isRead, onMarkRead, onMarkAllRead, onAction, compact }: NervePanelProps) {
  const [filter, setFilter] = useState<'all' | NerveCategory>('all');
  const [priority, setPriority] = useState<'all' | NervePriority>('all');
  const list = useMemo(() => {
    const filtered = events.filter(
      (e) =>
        (filter === 'all' || e.category === filter) && (priority === 'all' || e.priority === priority)
    );
    if (priority !== 'all') return filtered;
    const rank: Record<NervePriority, number> = { critical: 0, high: 1, normal: 2 };
    return [...filtered].sort((a, b) => {
      const byP = rank[a.priority] - rank[b.priority];
      return byP !== 0 ? byP : b.atMs - a.atMs;
    });
  }, [events, filter, priority]);

  const shown = compact ? list.slice(0, 6) : list;

  return (
    <section className={compact ? 'cc-panel cc-nerve cc-nerve-compact' : 'cc-nerve-wrap'}>
      <header className="cc-panel-head">
        <div>
          <h2 className="cc-panel-title">
            Koji Nerve Center
            {unreadCount > 0 ? <span className="cc-count-badge">{unreadCount}</span> : null}
          </h2>
          <p className="cc-panel-sub">
            {events.filter((e) => e.priority === 'critical').length} kritis · {events.length} event aktif
          </p>
        </div>
        <div className="cc-chips">
          <button type="button" className="cc-chip cc-chip-ghost" onClick={onMarkAllRead}>
            <Check className="h-3 w-3" /> Tandai Semua Dibaca
          </button>
        </div>
      </header>

      <div className="cc-nerve-body">
        <div className="cc-filter-rows">
          <div className="cc-filter-row">
            <span className="cc-filter-label">Prioritas</span>
            <div className="cc-chips">
              {NERVE_PRIORITY_FILTERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`cc-chip ${priority === p.id ? 'is-active' : ''}`}
                  onClick={() => setPriority(p.id)}
                  aria-pressed={priority === p.id}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="cc-filter-row">
            <span className="cc-filter-label">Kategori</span>
            <div className="cc-chips">
              {NERVE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`cc-chip ${filter === f.id ? 'is-active' : ''}`}
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {shown.length === 0 ? (
          <EmptyState title="Tidak ada event aktif" hint="Event muncul otomatis dari order, permintaan layanan, stok, dan absensi." />
        ) : (
          <ul className="cc-nerve-list">
            {shown.map((e) => (
              <NerveRow key={e.id} event={e} unread={!isRead(e.id)} onMarkRead={onMarkRead} onAction={onAction} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ===========================================================================
// 4. SERVICE DESK
// ===========================================================================

const SERVICE_COLUMNS: { status: TableServiceRequest['status']; label: string }[] = [
  { status: 'pending', label: 'BARU' },
  { status: 'acknowledged', label: 'DITERIMA' },
  { status: 'in_progress', label: 'DIKERJAKAN' },
  { status: 'completed', label: 'SELESAI' },
];

/**
 * Priority is derived, never hand-set. A guest who is waiting to pay, or whose
 * table is unusable, outranks a tissue top-up; and every request escalates on
 * the clock so nothing sits in the queue unowned.
 */
export function servicePriority(
  req: TableServiceRequest,
  waitMin: number
): { level: 'critical' | 'high' | 'normal'; label: string } {
  if (req.status === 'cancelled') return { level: 'normal', label: 'Ditutup' };
  // A finished job is not an emergency. Without this the card kept its red
  // `Kritis · Nm` chip after completion, because the wait clock never stopped.
  if (req.status === 'completed') return { level: 'normal', label: 'Selesai' };
  if (waitMin >= 10 || req.requestType === 'bill' || req.requestType === 'facility') {
    return { level: 'critical', label: waitMin >= 10 ? `Kritis · ${waitMin}m` : 'Kritis' };
  }
  if (waitMin >= 5 || req.requestType === 'cleaning' || req.requestType === 'barista') {
    return { level: 'high', label: waitMin >= 5 ? `Penting · ${waitMin}m` : 'Penting' };
  }
  return { level: 'normal', label: 'Normal' };
}

export interface ServiceDeskProps {
  requests: TableServiceRequest[];
  focusedId: string | null;
  onAdvance: (req: TableServiceRequest, next: TableServiceRequest['status']) => void;
  onCancel: (req: TableServiceRequest) => void;
  onOpenTable: (code: string) => void;
}

export function ServiceDesk({ requests, focusedId, onAdvance, onCancel, onOpenTable }: ServiceDeskProps) {
  const grouped = useMemo(() => {
    const map = new Map<TableServiceRequest['status'], TableServiceRequest[]>();
    for (const col of SERVICE_COLUMNS) map.set(col.status, []);
    map.set('cancelled', []);
    for (const r of requests) {
      const arr = map.get(r.status) || [];
      arr.push(r);
      map.set(r.status, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => getFirestoreTimestampMs(a.createdAt) - getFirestoreTimestampMs(b.createdAt));
    }
    return map;
  }, [requests]);

  // Cancelled requests never occupy a working column, but they are the only record
  // of why a guest was not served, so they get their own collapsible history strip.
  const cancelled = grouped.get('cancelled') || [];
  const cancelledShown = cancelled.slice(-20).reverse();

  return (
    <section className="cc-panel cc-service">
      <header className="cc-panel-head">
        <div>
          <h2 className="cc-panel-title">Koji Service Desk</h2>
          <p className="cc-panel-sub">
            {grouped.get('pending')?.length || 0} baru · {grouped.get('in_progress')?.length || 0} dikerjakan ·{' '}
            {grouped.get('completed')?.length || 0} selesai
          </p>
        </div>
      </header>
      <div className="cc-kanban">
        {SERVICE_COLUMNS.map((col) => {
          const items = grouped.get(col.status) || [];
          const meta = SERVICE_PHASE_META[col.status];
          return (
            <div key={col.status} className="cc-kanban-col">
              <div className="cc-kanban-head">
                <span className={`cc-kanban-title ${meta.tone}`}>{col.label}</span>
                <span className="cc-kanban-count tabular-nums">{items.length}</span>
              </div>
              <div className="cc-kanban-body">
                {items.length === 0 ? <div className="cc-kanban-empty">Tidak ada antrean</div> : null}
                {items.map((req) => {
                  const waitMin = Math.max(
                    0,
                    Math.floor((Date.now() - getFirestoreTimestampMs(req.createdAt)) / 60000)
                  );
                  const priority = servicePriority(req, waitMin);
                  const detail = serviceRequestDetail(req);
                  return (
                    <article
                      key={req.id}
                      className={[
                        'cc-kanban-card',
                        focusedId === req.id ? 'is-focused' : '',
                        col.status === 'pending' && priority.level === 'critical' ? 'is-urgent' : '',
                      ].join(' ')}
                    >
                      <div className="cc-kanban-card-top">
                        <span className="cc-mono cc-kanban-table">Meja {req.tableCode}</span>
                        <span className={`cc-wait ${waitMin >= 5 ? 'is-hot' : ''}`}>
                          <Clock className="h-3 w-3" /> {waitMin}m
                        </span>
                      </div>
                      <div className="cc-kanban-label">{detail.title}</div>
                      {detail.description ? (
                        <div className="cc-kanban-desc">{detail.description}</div>
                      ) : null}
                      <div className="cc-kanban-id">
                        <span className="cc-mono">#{req.id.slice(-6).toUpperCase()}</span>
                        <span>{formatKojiDateTime(req.createdAt)}</span>
                      </div>
                      {detail.note ? (
                        <div className="cc-kanban-note">
                          <span className="cc-kanban-note-tag">Catatan tamu</span>
                          {detail.note}
                        </div>
                      ) : null}
                      {!detail.isKnownType ? (
                        <div className="cc-kanban-flag">
                          Tipe permintaan tidak dikenal: {String(req.requestType || '—')}
                        </div>
                      ) : null}
                      <div className="cc-kanban-meta">
                        <span className={`cc-priority cc-priority-${priority.level}`}>{priority.label}</span>
                  {req.customerName ? <span>{req.customerName}</span> : null}
                        {req.handledByEmail ? <span className="truncate">· {req.handledByEmail}</span> : null}
                      </div>
                      <div className="cc-kanban-actions">
                        {req.status === 'pending' && (
                          <>
                            <button type="button" className="cc-btn cc-btn-xs cc-btn-primary" onClick={() => onAdvance(req, 'acknowledged')}>
                              Terima
                            </button>
                            <button type="button" className="cc-btn cc-btn-xs cc-btn-ghost" onClick={() => onCancel(req)}>
                              Batal
                            </button>
                          </>
                        )}
                        {req.status === 'acknowledged' && (
                          <button type="button" className="cc-btn cc-btn-xs cc-btn-primary" onClick={() => onAdvance(req, 'in_progress')}>
                            Mulai
                          </button>
                        )}
                        {req.status === 'in_progress' && (
                          <button type="button" className="cc-btn cc-btn-xs cc-btn-primary" onClick={() => onAdvance(req, 'completed')}>
                            Selesai
                          </button>
                        )}
                        {col.status === 'completed' && (
                          <button type="button" className="cc-btn cc-btn-xs cc-btn-ghost" onClick={() => onOpenTable(req.tableCode)}>
                            <MapPin className="h-3 w-3" /> Meja {req.tableCode}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {cancelled.length > 0 ? (
        <details className="cc-cancel-hist">
          <summary className="cc-cancel-summary">
            <XCircle className="h-3.5 w-3.5" />
            Riwayat dibatalkan
            <span className="cc-kanban-count tabular-nums">{cancelled.length}</span>
            <span className="cc-cancel-hint">Termasuk alasan, staf, dan waktu</span>
          </summary>
          <ul className="cc-cancel-list">
            {cancelledShown.map((req) => {
              const detail = serviceRequestDetail(req);
              return (
                <li key={req.id} className="cc-cancel-row">
                  <div className="cc-cancel-main">
                    <span className="cc-mono cc-kanban-table">Meja {req.tableCode}</span>
                    <span className="cc-cancel-label">{detail.title}</span>
                    {req.customerName ? <span className="cc-cancel-muted">{req.customerName}</span> : null}
                  </div>
                  {detail.description || detail.note ? (
                    <div className="cc-cancel-detail">
                      {detail.description}
                      {detail.description && detail.note ? ' · ' : null}
                      {detail.note ? <span className="cc-cancel-note">Catatan tamu: {detail.note}</span> : null}
                    </div>
                  ) : null}
                  <div className="cc-cancel-reason">
                    {req.cancelReason || 'Tanpa alasan tercatat'}
                  </div>
                  <div className="cc-cancel-foot">
                    <span className="cc-cancel-muted cc-cancel-time">
                      {formatKojiDateTime(req.updatedAt ?? req.createdAt)}
                    </span>
                    {req.handledByEmail ? (
                      <span className="cc-cancel-muted truncate">oleh {req.handledByEmail}</span>
                    ) : null}
                    <button
                      type="button"
                      className="cc-btn cc-btn-xs cc-btn-ghost"
                      onClick={() => onOpenTable(req.tableCode)}
                    >
                      <MapPin className="h-3 w-3" /> Meja {req.tableCode}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {cancelled.length > cancelledShown.length ? (
            <p className="cc-cancel-more">
              Menampilkan {cancelledShown.length} terbaru dari {cancelled.length} pembatalan.
            </p>
          ) : null}
        </details>
      ) : null}
    </section>
  );
}

// ===========================================================================
// 5. OPERATIONS INTELLIGENCE
// ===========================================================================

export interface IntelligenceData {
  /**
   * All money/count fields below are computed over the selected `rangeDays`
   * window, not only "today". With the default range of 1 the window is the
   * current day, which is what the long-standing field names mean.
   */
  rangeDays: 1 | 7 | 30;
  todayRevenue: number;
  todayOrders: number;
  aov: number;
  /** Revenue of the equally long window immediately before the selected one. */
  yesterdayRevenue: number;
  activeOrders: number;
  pendingPos: number;
  preparing: number;
  ready: number;
  delayed: number;
  occupiedTables: number;
  availableTables: number;
  activeRequests: number;
  lowStock: WarehouseItem[];
  outOfStock: WarehouseItem[];
  stockMovementToday: number;
  onDuty: number;
  clockedOutToday: number;
  topProducts: { name: string; qty: number; rev: number }[];
  byHour: { hour: number; orders: number; revenue: number }[];
  byCategory: { name: string; revenue: number }[];
  weekTrend: { label: string; revenue: number }[];
}

export function buildIntelligence(params: {
  orders: KojiOrder[];
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  inventoryLogs: InventoryLog[];
  attendance: AttendanceRecord[];
  liveTables: LiveTable[];
  serviceRequests: TableServiceRequest[];
  nowMs: number;
  /** Selected analytics window. 1 = today, 7 / 30 = rolling days including today. */
  rangeDays?: 1 | 7 | 30;
}): IntelligenceData {
  const {
    orders,
    products,
    warehouseItems,
    inventoryLogs,
    attendance,
    liveTables,
    serviceRequests,
    nowMs,
    rangeDays = 1,
  } = params;
  const valid = orders.filter((o) => o.status !== 'cancelled');
  const startOfToday = new Date(new Date(nowMs).getFullYear(), new Date(nowMs).getMonth(), new Date(nowMs).getDate()).getTime();
  const DAY = 86400000;
  // Rolling window that ends at the end of today. `rangeDays = 1` reproduces
  // the original "today only" behaviour, so the default is unchanged.
  const windowStart = startOfToday - (rangeDays - 1) * DAY;
  const windowEnd = startOfToday + DAY;
  const prevWindowStart = windowStart - rangeDays * DAY;
  const inWindow = (o: KojiOrder) => {
    const ms = getFirestoreTimestampMs(o.createdAt);
    return ms >= windowStart && ms < windowEnd;
  };
  const todays = valid.filter(inWindow);
  const previous = valid.filter((o) => {
    const ms = getFirestoreTimestampMs(o.createdAt);
    return ms >= prevWindowStart && ms < windowStart;
  });
  const todayRevenue = todays.reduce((s, o) => s + (o.total || 0), 0);
  const yesterdayRevenue = previous.reduce((s, o) => s + (o.total || 0), 0);
  const active = orders.filter((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready');

  const byHourMap = new Map<number, { orders: number; revenue: number }>();
  for (let h = 8; h <= 22; h++) byHourMap.set(h, { orders: 0, revenue: 0 });
  const itemMap = new Map<string, { qty: number; rev: number }>();
  const catMap = new Map<string, number>();
  const productCat = new Map(products.map((p) => [p.id, p.category]));

  // Products / categories follow the selected window; the hourly profile is a
  // single-day shape and is always measured on today, which is what its axis says.
  for (const o of todays) {
    for (const it of o.items) {
      const cur = itemMap.get(it.name) || { qty: 0, rev: 0 };
      cur.qty += it.qty;
      cur.rev += it.price * it.qty;
      itemMap.set(it.name, cur);
      const cat = productCat.get(it.productId) || 'Lainnya';
      catMap.set(cat, (catMap.get(cat) || 0) + it.price * it.qty);
    }
  }

  for (const o of valid) {
    const ms = getFirestoreTimestampMs(o.createdAt);
    if (ms < startOfToday || ms >= windowEnd) continue;
    const hour = new Date(ms).getHours();
    const slot = byHourMap.get(hour) || { orders: 0, revenue: 0 };
    slot.orders += 1;
    slot.revenue += o.total || 0;
    byHourMap.set(hour, slot);
  }

  // The trend strip always shows the window it describes: 7 days when the
  // dashboard is on "today" (the spec's 7-day trend), otherwise the selected one.
  const trendDays = rangeDays === 1 ? 7 : rangeDays;
  const weekTrend: { label: string; revenue: number }[] = [];
  for (let i = trendDays - 1; i >= 0; i--) {
    const dayStart = startOfToday - i * DAY;
    const dayEnd = dayStart + DAY;
    const total = valid
      .filter((o) => {
        const ms = getFirestoreTimestampMs(o.createdAt);
        return ms >= dayStart && ms < dayEnd;
      })
      .reduce((s, o) => s + (o.total || 0), 0);
    weekTrend.push({
      label:
        trendDays > 7
          ? String(new Date(dayStart).getDate())
          : new Date(dayStart).toLocaleDateString('id-ID', { weekday: 'short' }),
      revenue: total,
    });
  }

  const todayKey = dateKeyOf(nowMs);
  const clockIns = attendance.filter((a) => a.type === 'clock_in' && a.dateKey === todayKey);
  const clockOuts = attendance.filter((a) => a.type === 'clock_out' && a.dateKey === todayKey);
  const outEmails = new Set(clockOuts.map((a) => a.staffEmail));
  const onDuty = clockIns.filter((a) => !outEmails.has(a.staffEmail)).length;

  return {
    rangeDays,
    todayRevenue,
    todayOrders: todays.length,
    aov: todays.length ? Math.round(todayRevenue / todays.length) : 0,
    yesterdayRevenue,
    activeOrders: active.length,
    pendingPos: orders.filter((o) => o.status === 'pending' && !o.posConfirmed).length,
    preparing: orders.filter((o) => o.status === 'preparing').length,
    ready: orders.filter((o) => o.status === 'ready').length,
    delayed: liveTables.filter((t) => t.delayed).reduce((s, t) => s + t.orders.length, 0),
    occupiedTables: liveTables.filter((t) => t.status !== 'available' && t.status !== 'out_of_service').length,
    availableTables: liveTables.filter((t) => t.status === 'available').length,
    activeRequests: serviceRequests.filter(
      (r) => r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress'
    ).length,
    lowStock: warehouseItems.filter((w) => w.currentStock > 0 && w.currentStock <= w.minStock),
    outOfStock: warehouseItems.filter((w) => w.currentStock <= 0),
    stockMovementToday: inventoryLogs.filter((l) => dateKeyOf(getFirestoreTimestampMs(l.createdAt)) === todayKey).length,
    onDuty,
    clockedOutToday: clockOuts.length,
    topProducts: Array.from(itemMap.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5),
    byHour: Array.from(byHourMap.entries())
      .map(([hour, v]) => ({ hour, ...v }))
      .sort((a, b) => a.hour - b.hour),
    byCategory: Array.from(catMap.entries())
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6),
    weekTrend,
  };
}

export type DrillKey =
  | 'activeOrders'
  | 'pendingPos'
  | 'preparing'
  | 'ready'
  | 'delayed'
  | 'occupied'
  | 'available'
  | 'requests'
  | 'revenue'
  | 'lowStock'
  | 'outOfStock'
  | 'onDuty';

export interface OperationsIntelligenceProps {
  data: IntelligenceData;
  onDrill: (key: DrillKey) => void;
  rangeDays: 1 | 7 | 30;
  onRange: (days: 1 | 7 | 30) => void;
  /** Operational-area filter for the table metrics (spec §4 "Operational Area"). */
  areas: string[];
  area: string;
  onArea: (area: string) => void;
  /** Status filter for the table metrics (spec §4 "Status"). */
  status: 'all' | TableStatus;
  onStatus: (status: 'all' | TableStatus) => void;
  branchLabel: string;
}

function MiniBar({
  value,
  max,
  tone = 'green',
  label,
}: {
  value: number;
  max: number;
  tone?: 'green' | 'orange';
  label: string;
}) {
  const isZero = value === 0;
  const pct = !isZero && max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`cc-minibar-row ${isZero ? 'is-zero' : ''}`}>
      <span className="cc-minibar-label">{label}</span>
      <span className="cc-minibar-track" role="img" aria-label={`${label}: ${value}`}>
        <span
          className={`cc-minibar-fill cc-fill-${tone} ${isZero ? 'is-zero' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="cc-minibar-value tabular-nums">{value}</span>
    </div>
  );
}

/**
 * Two single-axis charts side by side rather than one dual-axis chart: revenue and
 * order count are different scales, and a shared frame would make both lie.
 */
function HourlyCharts({ byHour }: { byHour: IntelligenceData['byHour'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const maxOrders = Math.max(0, ...byHour.map((h) => h.orders));
  const maxRevenue = Math.max(0, ...byHour.map((h) => h.revenue));
  const totalOrders = byHour.reduce((sum, h) => sum + h.orders, 0);
  const totalRevenue = byHour.reduce((sum, h) => sum + h.revenue, 0);
  const active = hover !== null ? byHour.find((h) => h.hour === hover) : null;

  const renderBars = (metric: 'orders' | 'revenue') => {
    const max = metric === 'orders' ? maxOrders : maxRevenue;
    const total = metric === 'orders' ? totalOrders : totalRevenue;
    const tone = metric === 'orders' ? 'green' : 'orange';
    return (
      <div
        className={`cc-bars ${total > 0 ? '' : 'is-empty'}`}
        role="img"
        aria-label={
          metric === 'orders'
            ? 'Grafik order per jam hari ini'
            : 'Grafik omzet per jam hari ini'
        }
      >
        {total === 0 ? (
          <span className="cc-bars-empty-note">Belum ada data hari ini</span>
        ) : null}
        {byHour.map((h) => {
          const v = h[metric];
          const height = max > 0 ? (v / max) * 100 : 0;
          return (
            <button
              key={`${metric}-${h.hour}`}
              type="button"
              className="cc-bar-slot"
              onMouseEnter={() => setHover(h.hour)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(h.hour)}
              onBlur={() => setHover(null)}
              aria-label={
                metric === 'orders'
                  ? `${String(h.hour).padStart(2, '0')}:00, ${h.orders} order`
                  : `${String(h.hour).padStart(2, '0')}:00, ${formatIDR(h.revenue)}`
              }
            >
              <span
                className={`cc-bar cc-fill-${tone} ${hover === h.hour ? 'is-hover' : ''} ${
                  v === 0 ? 'is-zero' : ''
                }`}
                style={{ height: `${height}%` }}
              />
              <span className="cc-bar-tick">{String(h.hour).padStart(2, '0')}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="cc-charts">
      <div className="cc-charts-legend">
        <span className="cc-charts-legend-title">Per Jam</span>
        {active ? (
          <span className="cc-charts-tooltip">
            {String(active.hour).padStart(2, '0')}:00 · {active.orders} order · {formatIDR(active.revenue)}
          </span>
        ) : (
          <span className="cc-charts-hint">Arahkan ke batang untuk detail</span>
        )}
      </div>
      <div className="cc-chart-grid">
        <figure className="cc-chart">
          <figcaption>Order per jam</figcaption>
          {renderBars('orders')}
        </figure>
        <figure className="cc-chart">
          <figcaption>Omzet per jam</figcaption>
          {renderBars('revenue')}
        </figure>
      </div>
      <div className="cc-chart-scale">
        <span>Maks order {maxOrders}</span>
        <span>Maks omzet {formatIDR(maxRevenue)}</span>
      </div>
    </div>
  );
}

export function OperationsIntelligence({
  data,
  onDrill,
  rangeDays,
  onRange,
  areas,
  area,
  onArea,
  status,
  onStatus,
  branchLabel,
}: OperationsIntelligenceProps) {
  const delta =
    data.yesterdayRevenue > 0
      ? Math.round(((data.todayRevenue - data.yesterdayRevenue) / data.yesterdayRevenue) * 100)
      : 0;
  const weekTrendMax = Math.max(0, ...data.weekTrend.map((x) => x.revenue));
  // Every label names the window it measures, so a 7-day number is never
  // presented under "Hari Ini".
  const windowWord = rangeDays === 1 ? 'Hari Ini' : `${rangeDays} Hari`;
  const periodWord = rangeDays === 1 ? 'hari ini' : `${rangeDays} hari`;
  const compareWord = rangeDays === 1 ? 'vs kemarin' : `vs ${rangeDays} hari sebelumnya`;
  const trendWord = rangeDays === 1 ? '7 Hari' : `${rangeDays} Hari`;
  const filtered = area !== 'all' || status !== 'all';
  return (
    <div className="cc-intel">
      {/* Spec §4 filter row: Date · Branch · Operational Area · Status.
          Date and Branch change the underlying snapshot in the parent; Area and
          Status narrow the table + record sets this panel reports on. */}
      <div className="cc-filter-bar" role="group" aria-label="Filter dashboard">
        <span className="cc-filter-label">Tanggal</span>
        <div className="cc-chips">
          {([1, 7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              className={`cc-chip ${rangeDays === d ? 'is-active' : ''}`}
              onClick={() => onRange(d)}
              aria-pressed={rangeDays === d}
            >
              {d === 1 ? 'Hari Ini' : `${d} Hari`}
            </button>
          ))}
        </div>

        <span className="cc-filter-label">Cabang</span>
        <span className="cc-filter-static" title="Ubah cabang lewat pemilih cabang di header">
          {branchLabel}
        </span>

        <span className="cc-filter-label">Area</span>
        <div className="cc-chips">
          <button
            type="button"
            className={`cc-chip ${area === 'all' ? 'is-active' : ''}`}
            onClick={() => onArea('all')}
            aria-pressed={area === 'all'}
          >
            Semua
          </button>
          {areas.map((a) => (
            <button
              key={a}
              type="button"
              className={`cc-chip ${area === a ? 'is-active' : ''}`}
              onClick={() => onArea(a)}
              aria-pressed={area === a}
            >
              {a}
            </button>
          ))}
        </div>

        <span className="cc-filter-label">Status</span>
        <select
          className="cc-filter-select"
          value={status}
          onChange={(e) => onStatus(e.target.value as 'all' | TableStatus)}
          aria-label="Filter status meja"
        >
          <option value="all">Semua Status</option>
          {(Object.keys(TABLE_STATUS_META) as TableStatus[]).map((s) => (
            <option key={s} value={s}>
              {TABLE_STATUS_META[s].label}
            </option>
          ))}
        </select>

        {filtered ? (
          <button
            type="button"
            className="cc-chip cc-chip-ghost"
            onClick={() => {
              onArea('all');
              onStatus('all');
            }}
          >
            Reset filter
          </button>
        ) : null}
      </div>
      <div className="cc-kpi-row">
        <CommandKpiTile
          Icon={BellRing}
          label="Order Aktif"
          value={String(data.activeOrders).padStart(2, '0')}
          accent="orange"
          hint={<span>{data.pendingPos} menunggu POS · {data.preparing} diracik</span>}
          onClick={() => onDrill('activeOrders')}
        />
        <CommandKpiTile
          Icon={Users}
          label="Meja Terisi"
          value={`${data.occupiedTables}/${data.occupiedTables + data.availableTables}`}
          accent="green"
          hint={<span>{data.availableTables} meja siap dipakai</span>}
          onClick={() => onDrill('occupied')}
        />
        <CommandKpiTile
          Icon={HandPlatter}
          label="Permintaan Layanan"
          value={String(data.activeRequests).padStart(2, '0')}
          accent="red"
          hint={<span>{data.delayed} order terlambat</span>}
          onClick={() => onDrill('requests')}
        />
        <CommandKpiTile
          Icon={CupSoda}
          label={`Omzet ${windowWord}`}
          value={formatIDR(data.todayRevenue)}
          accent="green"
          hint={
            data.yesterdayRevenue > 0 ? (
              <Delta value={delta} suffix={`% ${compareWord}`} />
            ) : data.todayRevenue > 0 ? (
              <span>{rangeDays === 1 ? 'Kemarin' : `Periode ${rangeDays} hari sebelumnya`} belum ada omzet</span>
            ) : (
              <span>Belum ada transaksi</span>
            )
          }
          onClick={() => onDrill('revenue')}
        />
      </div>

      <div className="cc-intel-grid">
        <section className="cc-panel">
          <div className="cc-panel-head">
            <div>
              <h2 className="cc-panel-title">Live Operations</h2>
              <p className="cc-panel-sub">
                Setiap angka membuka daftar record di baliknya
                {filtered ? ' · angka meja mengikuti filter di atas' : ''}
              </p>
            </div>
            {filtered ? (
              <span className="cc-filter-badge">
                {area !== 'all' ? area : 'Semua area'} ·{' '}
                {status === 'all' ? 'Semua status' : TABLE_STATUS_META[status].label}
              </span>
            ) : null}
          </div>
          <div className="cc-stat-grid">
            {[
              { key: 'activeOrders' as DrillKey, label: 'Order aktif', value: data.activeOrders },
              { key: 'pendingPos' as DrillKey, label: 'Menunggu POS', value: data.pendingPos, hot: data.pendingPos > 0 },
              { key: 'preparing' as DrillKey, label: 'Diracik', value: data.preparing },
              { key: 'ready' as DrillKey, label: 'Siap antar', value: data.ready },
              { key: 'delayed' as DrillKey, label: 'Terlambat', value: data.delayed, hot: data.delayed > 0 },
              { key: 'occupied' as DrillKey, label: 'Meja terisi', value: data.occupiedTables },
              { key: 'available' as DrillKey, label: 'Meja tersedia', value: data.availableTables },
              { key: 'requests' as DrillKey, label: 'Layanan aktif', value: data.activeRequests, hot: data.activeRequests > 0 },
            ].map((stat) => (
              <button
                key={stat.key}
                type="button"
                className={`cc-stat ${stat.hot ? 'is-hot' : ''}`}
                onClick={() => onDrill(stat.key)}
              >
                <span className="cc-stat-value tabular-nums">
                  {String(stat.value).padStart(2, '0')}
                </span>
                <span className="cc-stat-label">{stat.label}</span>
                <ArrowRight className="cc-stat-arrow h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="cc-section-label">Business Performance</div>
          <div className="cc-perf-row">
            <div>
              <div className="cc-perf-value tabular-nums">{formatIDR(data.todayRevenue)}</div>
              <div className="cc-perf-label">Omzet {periodWord}</div>
            </div>
            <div>
              <div className="cc-perf-value tabular-nums">{data.todayOrders}</div>
              <div className="cc-perf-label">Transaksi</div>
            </div>
            <div>
              <div className="cc-perf-value tabular-nums">{formatIDR(data.aov)}</div>
              <div className="cc-perf-label">AOV</div>
            </div>
            <div>
              <div className="cc-perf-value tabular-nums">{data.activeRequests}</div>
              <div className="cc-perf-label">Layanan aktif</div>
            </div>
          </div>
        </section>

        <section className="cc-panel">
          <div className="cc-panel-head">
            <div>
              <h2 className="cc-panel-title">Hourly Orders &amp; Revenue</h2>
              <p className="cc-panel-sub">Hari ini · dua skala terpisah, bukan satu grafik dua sumbu</p>
            </div>
          </div>
          <HourlyCharts byHour={data.byHour} />
        </section>

        <section className="cc-panel">
          <div className="cc-panel-head">
            <div>
              <h2 className="cc-panel-title">Inventory Intelligence</h2>
              <p className="cc-panel-sub">Dari warehouseItems · selalu hidup</p>
            </div>
            <button type="button" className="cc-chip cc-chip-ghost" onClick={() => onDrill('lowStock')}>
              Buka Gudang
            </button>
          </div>
          <div className="cc-mini-list">
            <MiniBar value={data.lowStock.length} max={Math.max(1, data.lowStock.length + 3)} tone="orange" label="Stok minimum" />
            <MiniBar value={data.outOfStock.length} max={Math.max(1, data.outOfStock.length + 3)} tone="orange" label="Stok habis" />
            <MiniBar value={data.stockMovementToday} max={Math.max(1, data.stockMovementToday)} label="Mutasi stok hari ini" />
          </div>
          {data.lowStock.length === 0 && data.outOfStock.length === 0 ? (
            <div className="cc-inline-note">Semua bahan di batas aman.</div>
          ) : (
            <ul className="cc-stock-list">
              {[...data.outOfStock, ...data.lowStock].slice(0, 4).map((w) => (
                <li key={w.id}>
                  <Package className="h-3.5 w-3.5" />
                  <span className="cc-stock-name">{w.name}</span>
                  <span className={`cc-stock-qty tabular-nums ${w.currentStock <= 0 ? 'is-out' : ''}`}>
                    {w.currentStock} / min {w.minStock} {w.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="cc-section-label">Staff Intelligence</div>
          <div className="cc-perf-row">
            <div>
              <div className="cc-perf-value tabular-nums">{data.onDuty}</div>
              <div className="cc-perf-label">On duty</div>
            </div>
            <div>
              <div className="cc-perf-value tabular-nums">{data.clockedOutToday}</div>
              <div className="cc-perf-label">Sudah clock-out</div>
            </div>
          </div>
        </section>

        <section className="cc-panel">
          <div className="cc-panel-head">
            <div>
              <h2 className="cc-panel-title">Best Sellers &amp; Kategori</h2>
              <p className="cc-panel-sub">{windowWord} · dari order yang tercatat</p>
            </div>
          </div>
          {data.topProducts.length === 0 ? (
            <EmptyState title="Belum ada transaksi hari ini" hint="Penjualan akan tampil di sini begitu kasir menutup order pertama." />
          ) : (
            <ul className="cc-top-list">
              {data.topProducts.map((p, i) => (
                <li key={p.name}>
                  <span className="cc-rank">{i + 1}</span>
                  <span className="cc-top-name">{p.name}</span>
                  <span className="cc-top-qty tabular-nums">{p.qty}×</span>
                  <span className="cc-top-rev tabular-nums">{formatIDR(p.rev)}</span>
                </li>
              ))}
            </ul>
          )}
          {data.byCategory.length > 0 ? (
            <div className="cc-cat-row">
              {data.byCategory.map((c) => (
                <span key={c.name} className="cc-cat-chip">
                  {c.name} · {formatIDR(c.revenue)}
                </span>
              ))}
            </div>
          ) : null}
          <div className="cc-section-label">Tren {trendWord}</div>
          {weekTrendMax > 0 ? (
            <div className="cc-trend">
              {data.weekTrend.map((d) => (
                <div key={d.label} className="cc-trend-col">
                  <span
                    className={`cc-trend-bar ${d.revenue === 0 ? 'is-zero' : ''}`}
                    style={{ height: `${d.revenue === 0 ? 3 : Math.max(4, (d.revenue / weekTrendMax) * 100)}%` }}
                    title={`${d.label}: ${formatIDR(d.revenue)}`}
                  />
                  <span className="cc-trend-label">{d.label}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="cc-trend is-empty">
              {data.weekTrend.map((d) => (
                <div key={d.label} className="cc-trend-col">
                  <span className="cc-trend-bar is-zero" style={{ height: '3%' }} title={`${d.label}: ${formatIDR(d.revenue)}`} />
                  <span className="cc-trend-label">{d.label}</span>
                </div>
              ))}
              <span className="cc-trend-empty-note">Belum ada omzet dalam 7 hari</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ===========================================================================
// 6. COMMAND HEADER
// ===========================================================================

export interface CommandHeaderProps {
  branches: { id: string; name: string }[];
  branchId: string;
  onBranch: (id: string) => void;
  live: boolean;
  unreadCount: number;
  muted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolume: (v: number) => void;
  desktopEnabled: boolean;
  desktopPermission: NotificationPermission | 'unsupported';
  onToggleDesktop: () => void;
  soundPreset: NerveSoundPreset;
  onSoundPreset: (next: NerveSoundPreset) => void;
  onTestSound: () => void;
  onOpenNerve: () => void;
  userName: string;
  userEmail: string;
  photoUrl: string | null;
  roleLabel: string;
  /** When true the built-in user chip is hidden because the host header renders it. */
  compact?: boolean;
  title?: string;
  subtitle?: string;
  leading?: React.ReactNode;
  children?: React.ReactNode;
}

export function CommandHeader(props: CommandHeaderProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <header className="cc-topbar">
      <div className="cc-topbar-left">
        <span className="cc-brand-mark">
          <Store className="h-4 w-4" />
        </span>
        {props.leading}
        <div>
          <div className="cc-topbar-title">{props.title || 'Operations Command Center'}</div>
          <div className="cc-topbar-sub">
            <select
              className="cc-branch-select"
              value={props.branchId}
              onChange={(e) => props.onBranch(e.target.value)}
              aria-label="Pilih cabang"
            >
              {props.branches.length === 0 ? <option value="">Koji Space</option> : null}
              {props.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            {props.subtitle ? <span className="cc-topbar-subtext">{props.subtitle}</span> : null}
          </div>
        </div>
      </div>

      <div className="cc-topbar-right">
        <span className={`cc-live ${props.live ? 'is-live' : ''}`}>
          <span className="cc-live-dot" /> {props.live ? 'LIVE' : 'OFFLINE'}
        </span>
        <span className="cc-clock">
          <Clock className="h-3.5 w-3.5" />
          {now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} ·{' '}
          {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
        </span>

        <div className="cc-bell-wrap">
          <button
            type="button"
            className="cc-bell"
            onClick={props.onOpenNerve}
            aria-label={`Buka Nerve Center${props.unreadCount ? `, ${props.unreadCount} belum dibaca` : ''}`}
          >
            <Bell className="h-4 w-4" />
            {props.unreadCount > 0 ? <span className="cc-bell-badge">{props.unreadCount}</span> : null}
          </button>
        </div>

        <button
          type="button"
          className="cc-icon-btn"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Pengaturan notifikasi"
          title="Pengaturan notifikasi"
        >
          <MonitorSpeaker className="h-4 w-4" />
        </button>

        <div className="cc-userchip">
          {props.photoUrl ? (
            <img src={props.photoUrl} alt="" referrerPolicy="no-referrer" className="cc-userchip-img" />
          ) : (
            <span className="cc-userchip-img cc-userchip-fallback">
              <Users className="h-4 w-4" />
            </span>
          )}
          <span className="cc-userchip-text">
            <span className="cc-userchip-name">{props.userName}</span>
            <span className="cc-userchip-role">{props.roleLabel}</span>
          </span>
        </div>
        {props.children}
      </div>

      {settingsOpen ? (
        <div className="cc-notif-settings" role="dialog" aria-label="Pengaturan notifikasi">
          <div className="cc-notif-settings-head">
            <strong>Notifikasi</strong>
            <button type="button" className="cc-icon-btn" onClick={() => setSettingsOpen(false)} aria-label="Tutup">
              <XCircle className="h-4 w-4" />
            </button>
          </div>
          <label className="cc-switch-row">
            <span>{props.muted ? <BellOff className="h-4 w-4" /> : <BellRing className="h-4 w-4" />} Suara alarm</span>
            <input type="checkbox" checked={!props.muted} onChange={props.onToggleMute} className="cc-switch" />
          </label>
          <label className="cc-range-row">
            <span className="cc-range-label">
              <Volume2 className="h-4 w-4" /> Volume {props.volume}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={props.volume}
              onChange={(e) => props.onVolume(Number(e.target.value))}
              className="cc-range"
            />
          </label>
          <div className="cc-range-row" role="group" aria-label="Pilih nada alarm">
            <span className="cc-range-label">
              <BellRing className="h-4 w-4" /> Nada alarm
            </span>
            <div className="cc-sound-grid">
              {NERVE_SOUND_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`cc-sound-option ${props.soundPreset === preset.id ? 'is-active' : ''}`}
                  onClick={() => props.onSoundPreset(preset.id)}
                  title={preset.description}
                  aria-pressed={props.soundPreset === preset.id}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="cc-notif-note">
              {NERVE_SOUND_PRESETS.find((p) => p.id === props.soundPreset)?.description}
            </p>
          </div>
          <button
            type="button"
            className="cc-btn cc-btn-xs"
            onClick={props.onTestSound}
            disabled={props.soundPreset === 'none'}
          >
            Coba Suara
          </button>
          <div className="cc-notif-sep" />
          <button type="button" className="cc-btn cc-btn-xs" onClick={props.onToggleDesktop}>
            {props.desktopEnabled ? 'Matikan Notifikasi Desktop' : 'Aktifkan Notifikasi Desktop'}
          </button>
          <p className="cc-notif-note">
            {props.desktopPermission === 'unsupported'
              ? 'Browser ini tidak mendukung Notification API.'
              : props.desktopPermission === 'denied'
              ? 'Izin notifikasi diblokir. Ubah di pengaturan situs browser.'
              : props.desktopEnabled
              ? 'Aktif hanya saat tab di belakang. Ini bukan Web Push: tidak berjalan setelah tab ditutup.'
              : 'Meminta izin browser. Berjalan hanya saat tab di belakang.'}
          </p>
        </div>
      ) : null}
    </header>
  );
}

// ===========================================================================
// 7. NERVE DRAWER (desktop right / mobile bottom sheet)
// ===========================================================================

export function NerveDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="cc-nerve-layer" role="dialog" aria-label="Koji Nerve Center">
      <button type="button" className="cc-scrim" aria-label="Tutup Nerve Center" onClick={onClose} />
      <aside className="cc-nerve-drawer">{children}</aside>
    </div>
  );
}

// ===========================================================================
// 8. DRILL-DOWN PANEL
// ===========================================================================

export function DrillDownPanel({
  title,
  subtitle,
  rows,
  onClose,
  onOpen,
}: {
  title: string;
  subtitle: string;
  rows: { id: string; primary: string; secondary: string; tertiary?: string; onClick?: () => void }[];
  onClose: () => void;
  onOpen?: () => void;
}) {
  return (
    <div className="cc-drawer-layer" role="dialog" aria-label={title}>
      <button type="button" className="cc-scrim" aria-label="Tutup" onClick={onClose} />
      <aside className="cc-drawer cc-drawer-narrow">
        <header className="cc-drawer-head">
          <div>
            <div className="cc-drawer-kicker cc-mono">{subtitle}</div>
            <h2 className="cc-drawer-title">{title}</h2>
          </div>
          <button type="button" className="cc-icon-btn" onClick={onClose} aria-label="Tutup">
            <XCircle className="h-5 w-5" />
          </button>
        </header>
        <div className="cc-drawer-body">
          {rows.length === 0 ? (
            <EmptyState title="Tidak ada record" hint="Angka nol berarti memang belum ada data, bukan data yang disembunyikan." />
          ) : (
            <ul className="cc-drill-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={r.onClick} disabled={!r.onClick} className="cc-drill-row">
                    <span className="cc-drill-primary">{r.primary}</span>
                    <span className="cc-drill-secondary">{r.secondary}</span>
                    {r.tertiary ? <span className="cc-drill-tertiary tabular-nums">{r.tertiary}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {onOpen ? (
          <footer className="cc-drawer-foot">
            <button type="button" className="cc-btn cc-btn-primary" onClick={onOpen}>
              Buka Modul Terkait
            </button>
          </footer>
        ) : null}
      </aside>
    </div>
  );
}

/**
 * Re-derives events for the compact overview panel without owning the alert
 * state; the shared hook in BackOffice owns dedupe and audio.
 */
export function useDerivedEvents(params: {
  orders: KojiOrder[];
  serviceRequests: TableServiceRequest[];
  warehouseItems: WarehouseItem[];
  attendance: AttendanceRecord[];
  storeConfig: StoreConfig;
  enabled: boolean;
}): NerveEvent[] {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!params.enabled) return undefined;
    const t = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, [params.enabled]);
  return useMemo(
    () =>
      params.enabled
        ? deriveNerveEvents({ ...params, nowMs })
        : [],
    [params, nowMs]
  );
}

export function RoleLegend({ role }: { role: StaffRole }) {
  const roleCopy: Record<StaffRole, string> = {
    owner: 'Semua event, termasuk finance dan audit.',
    manager: 'Operasional, performa, dan event kritis.',
    kasir: 'Antrean order, pembayaran, dan permintaan layanan.',
    barista: 'Antrean bar dan permintaan layanan meja.',
    runner: 'Antrean antar dan permintaan layanan meja.',
  };
  return (
    <div className="cc-role-legend">
      <ShieldHint /> {roleCopy[role]}
    </div>
  );
}

function ShieldHint() {
  return <CircleDot className="h-3.5 w-3.5 inline-block align-[-2px] mr-1 opacity-60" />;
}
