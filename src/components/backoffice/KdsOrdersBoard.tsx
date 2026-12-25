import React, { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowDownToLine,
  Ban,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  GripVertical,
  History,
  KanbanSquare,
  Maximize2,
  MessageCircle,
  Minimize2,
  MonitorCheck,
  Moon,
  PackageCheck,
  Printer,
  ReceiptText,
  Search,
  Sun,
  TableProperties,
  X,
} from 'lucide-react';
import {
  KojiOrder,
  KojiProduct,
  ORDER_CHANNELS,
  OrderChannel,
  OrderStatus,
  PaymentStatus,
  ProductCategory,
  StoreConfig,
  formatIDR,
  formatKojiDateTime,
  getFirestoreTimestampMs,
  getOrderPaymentExpiresAtMs,
} from '../../data/kojiOpsData';
import { db } from '../../firebase';
import { loadThermalPaperWidth, printKitchenTicket } from '../../utils/thermalPrint';
import { KdsDrawerTab } from './KdsOrderDrawer';

type ViewMode = 'pipeline' | 'table';
type StationFilter = 'all' | 'bar' | 'kitchen';
type PipelineStatus = 'pending' | 'preparing' | 'ready';
type HistoryStatusFilter = 'all' | 'completed' | 'cancelled';

interface KdsOrdersBoardProps {
  orders: KojiOrder[];
  products: KojiProduct[];
  storeConfig: StoreConfig;
  loadingOrders: boolean;
  kdsDark: boolean;
  onToggleKdsDark: () => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  channelFilter: 'all' | OrderChannel;
  onChannelFilterChange: (ch: 'all' | OrderChannel) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onOpenPos: () => void;
  onOpenOrder: (order: KojiOrder, initialTab: KdsDrawerTab) => void;
  onUpdateOrder: (
    order: KojiOrder,
    patch: {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      confirmToPos?: boolean;
      cancelReason?: string;
    }
  ) => Promise<void>;
}

interface KdsOrdersBoardWithTableProps extends KdsOrdersBoardProps {
  tableContent: React.ReactNode;
}

const KITCHEN_CATEGORIES = new Set<ProductCategory>(['Snack', 'Main Course']);

const PIPELINE_COLUMNS: {
  status: PipelineStatus;
  title: string;
  subtitle: string;
  accentText: string;
  dropRing: string;
}[] = [
  {
    status: 'pending',
    title: 'Masuk & Antri POS',
    subtitle: 'Tarik ke POS untuk mulai racik & potong stok',
    accentText: 'text-amber-700 dark:text-amber-400',
    dropRing: 'ring-2 ring-amber-500/70 bg-amber-50/40 dark:bg-amber-950/20',
  },
  {
    status: 'preparing',
    title: 'Sedang Diracik',
    subtitle: 'Bar & Dapur aktif memproses pesanan',
    accentText: 'text-sky-700 dark:text-sky-400',
    dropRing: 'ring-2 ring-sky-500/70 bg-sky-50/40 dark:bg-sky-950/20',
  },
  {
    status: 'ready',
    title: 'Siap Diambil / Antar',
    subtitle: 'Menunggu serah terima ke meja atau kurir',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    dropRing: 'ring-2 ring-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20',
  },
];

function formatDurationMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getKdsReadTimestamp(orderId: string): number {
  try {
    return Number(window.localStorage.getItem(`koji_kds_chat_read_${orderId}`) || '0');
  } catch {
    return 0;
  }
}

function isKitchenItem(
  productId: string,
  productCategoryMap: Map<string, ProductCategory>
): boolean {
  const cat = productCategoryMap.get(productId);
  return cat ? KITCHEN_CATEGORIES.has(cat) : false;
}

function getOrderStations(
  order: KojiOrder,
  productCategoryMap: Map<string, ProductCategory>
): { hasBar: boolean; hasKitchen: boolean } {
  let hasBar = false;
  let hasKitchen = false;
  for (const item of order.items) {
    if (isKitchenItem(item.productId, productCategoryMap)) {
      hasKitchen = true;
    } else {
      hasBar = true;
    }
  }
  if (!hasBar && !hasKitchen) {
    hasBar = true;
  }
  return { hasBar, hasKitchen };
}

interface KdsTicketCardProps {
  order: KojiOrder;
  nowMs: number;
  unreadCount: number;
  stationFilter: StationFilter;
  productCategoryMap: Map<string, ProductCategory>;
  busyOrderId: string | null;
  onOpenOrder: (order: KojiOrder, tab: KdsDrawerTab) => void;
  onPrintTicket: (order: KojiOrder) => void;
  onAction: (
    order: KojiOrder,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus; confirmToPos?: boolean }
  ) => Promise<void>;
  isOverlay?: boolean;
}

const KdsTicketCardContent: React.FC<
  KdsTicketCardProps & {
    dragAttributes?: React.HTMLAttributes<HTMLElement>;
    dragListeners?: Record<string, unknown>;
  }
> = ({
  order,
  nowMs,
  unreadCount,
  stationFilter,
  productCategoryMap,
  busyOrderId,
  onOpenOrder,
  onPrintTicket,
  onAction,
  isOverlay = false,
  dragAttributes,
  dragListeners,
}) => {
  const createdMs = getFirestoreTimestampMs(order.createdAt) || nowMs;
  const elapsedMs = Math.max(0, nowMs - createdMs);
  const elapsedMinutes = elapsedMs / 60000;
  const timerTone =
    elapsedMinutes >= 10
      ? 'text-red-700 dark:text-red-400'
      : elapsedMinutes >= 5
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-neutral-600 dark:text-slate-400';

  const qrisExpiresMs = getOrderPaymentExpiresAtMs(order);
  const qrisRemainingMs = qrisExpiresMs > 0 ? qrisExpiresMs - nowMs : 0;
  const showQrisTtl =
    order.status === 'pending' &&
    order.paymentStatus !== 'paid' &&
    (order.paymentMethod || 'QRIS') === 'QRIS' &&
    qrisExpiresMs > 0;

  const isBusy = busyOrderId === order.id;
  const isPaid = order.paymentStatus === 'paid';

  const primaryAction =
    order.status === 'pending'
      ? {
          label: !order.posConfirmed ? 'Tarik ke POS & Mulai Buat' : 'Mulai Racik',
          patch: { status: 'preparing' as OrderStatus, confirmToPos: true },
          btnClass:
            'bg-[#EA580C] hover:bg-[#C2410C] text-white',
          icon: <ArrowDownToLine className="w-4 h-4 shrink-0" />,
        }
      : order.status === 'preparing'
      ? {
          label: 'Pesanan Siap',
          patch: { status: 'ready' as OrderStatus },
          btnClass:
            'bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white',
          icon: <ChefHat className="w-4 h-4 shrink-0" />,
        }
      : order.status === 'ready'
      ? {
          label: 'Selesai / Diambil',
          patch: { status: 'completed' as OrderStatus },
          btnClass:
            'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white',
          icon: <PackageCheck className="w-4 h-4 shrink-0" />,
        }
      : null;

  return (
    <div
      className={`rounded-xl border transition-colors ${
        isOverlay
          ? 'bg-white dark:bg-[#14261C] border-[#14261C] dark:border-emerald-500 shadow-2xl ring-2 ring-[#14261C]/20 dark:ring-emerald-500/30'
          : 'bg-white dark:bg-[#14261C] border-neutral-200 dark:border-[#243E2F] shadow-xs'
      } p-3.5 space-y-3 select-none`}
    >
      {/* Top Drag Header + Elapsed Timer */}
      <div className="flex items-start justify-between gap-2">
        <div
          {...(dragAttributes || {})}
          {...(dragListeners || {})}
          className="min-w-0 flex-1 flex items-start gap-2 cursor-grab active:cursor-grabbing touch-none"
          title="Seret kartu untuk memindah status"
        >
          <GripVertical className="w-4 h-4 text-neutral-400 dark:text-slate-500 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono font-bold text-sm text-neutral-900 dark:text-slate-100 tabular-nums">
                {order.orderNumber}
              </span>
              <span className="text-xs font-medium text-neutral-500 dark:text-slate-400">
                · {order.orderChannel || order.orderType}
              </span>
            </div>
            <div className="text-xs font-semibold text-neutral-800 dark:text-slate-200 truncate mt-0.5">
              {order.customerName} · {order.tableOrAddress}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div
            className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${timerTone}`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{formatDurationMMSS(elapsedMs)}</span>
          </div>
          {elapsedMinutes >= 10 && (
            <div className="text-[11px] font-semibold text-red-700 dark:text-red-400">
              Prioritas
            </div>
          )}
        </div>
      </div>

      {/* Metadata Line (Zero-Pill Discipline) */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-slate-400 border-y border-neutral-100 dark:border-[#243E2F] py-1.5">
        <span className="truncate">
          {order.paymentMethod || 'QRIS'} ·{' '}
          <strong
            className={
              isPaid
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }
          >
            {isPaid ? 'Lunas' : 'Belum Bayar'}
          </strong>
          {order.posConfirmed ? ' · POS Aktif' : ' · Menunggu POS'}
        </span>
        <span className="font-mono font-bold text-neutral-900 dark:text-slate-100 tabular-nums shrink-0">
          {formatIDR(order.total)}
        </span>
      </div>

      {/* 15-Minute QRIS TTL Notice */}
      {showQrisTtl && (
        <div
          className={`text-[11px] font-mono tabular-nums px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
            qrisRemainingMs <= 0
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span>{qrisRemainingMs <= 0 ? 'QRIS Kedaluwarsa' : 'Batas Bayar QRIS'}</span>
          <span className="font-bold">
            {qrisRemainingMs <= 0 ? '00:00' : formatDurationMMSS(qrisRemainingMs)}
          </span>
        </div>
      )}

      {/* Menu Items List */}
      <div className="space-y-1.5">
        {order.items.map((item, idx) => {
          const kitchen = isKitchenItem(item.productId, productCategoryMap);
          const mutedByStation =
            (stationFilter === 'bar' && kitchen) ||
            (stationFilter === 'kitchen' && !kitchen);

          return (
            <div
              key={`${order.id}-it-${idx}`}
              className={`flex items-start justify-between gap-2 text-xs leading-snug ${
                mutedByStation ? 'opacity-40' : 'text-neutral-900 dark:text-slate-100'
              }`}
            >
              <div className="min-w-0">
                <span className="font-mono font-bold tabular-nums mr-1.5">
                  {item.qty}×
                </span>
                <span className="font-semibold">{item.name}</span>
                {item.variant && (
                  <div className="text-[11px] text-neutral-500 dark:text-slate-400 pl-5">
                    {item.variant}
                  </div>
                )}
              </div>
              <span className="text-[11px] font-mono text-neutral-400 dark:text-slate-500 shrink-0">
                {kitchen ? 'Dapur' : 'Bar'}
              </span>
            </div>
          );
        })}
      </div>

      {order.notes && (
        <div className="text-xs px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200">
          Catatan: {order.notes}
        </div>
      )}

      {/* Action Controls (Touch >= 44px) */}
      {!isOverlay && (
        <div
          className="space-y-2 pt-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">
            {primaryAction && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAction(order, primaryAction.patch)}
                className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap ${primaryAction.btnClass}`}
              >
                {primaryAction.icon}
                <span className="truncate">{primaryAction.label}</span>
              </button>
            )}
            {!isPaid && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAction(order, { paymentStatus: 'paid' })}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Konfirmasi Pembayaran Lunas"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Lunas</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onPrintTicket(order)}
              className="min-h-[44px] px-2.5 py-2 rounded-lg border border-[#EA580C]/40 bg-orange-50 dark:bg-orange-950/35 text-[#C2410C] dark:text-orange-300 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              title="Cetak Tiket Bar/Dapur"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Tiket</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenOrder(order, 'chat')}
              className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                unreadCount > 0
                  ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/40 text-[#DC2626] dark:text-red-300'
                  : 'border-neutral-200 dark:border-[#2D4D3B] bg-neutral-50 dark:bg-[#1B3124]/80 text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-[#233E2E]'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Chat</span>
              {unreadCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#DC2626] text-white font-mono text-[11px] font-bold tabular-nums leading-none">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenOrder(order, 'detail')}
              className="min-h-[44px] px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-neutral-50 dark:bg-[#1B3124]/80 text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-[#233E2E] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ReceiptText className="w-4 h-4 shrink-0" />
              <span>Detail</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const DraggableKdsCard: React.FC<KdsTicketCardProps> = (props) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: props.order.id,
    data: { order: props.order },
  });

  const style: React.CSSProperties | undefined = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? 'opacity-30' : ''}
    >
      <KdsTicketCardContent
        {...props}
        dragAttributes={attributes}
        dragListeners={listeners}
      />
    </div>
  );
};

interface DroppableKdsColumnProps {
  status: PipelineStatus;
  title: string;
  subtitle: string;
  accentText: string;
  dropRing: string;
  orders: KojiOrder[];
  nowMs: number;
  unreadMap: Record<string, number>;
  stationFilter: StationFilter;
  productCategoryMap: Map<string, ProductCategory>;
  busyOrderId: string | null;
  onOpenOrder: (order: KojiOrder, tab: KdsDrawerTab) => void;
  onPrintTicket: (order: KojiOrder) => void;
  onAction: (
    order: KojiOrder,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus; confirmToPos?: boolean }
  ) => Promise<void>;
}

const DroppableKdsColumn: React.FC<DroppableKdsColumnProps> = ({
  status,
  title,
  subtitle,
  accentText,
  dropRing,
  orders,
  nowMs,
  unreadMap,
  stationFilter,
  productCategoryMap,
  busyOrderId,
  onOpenOrder,
  onPrintTicket,
  onAction,
}) => {
  const { isOver, setNodeRef } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      className={`rounded-xl border border-neutral-200 dark:border-[#243E2F] bg-neutral-100/80 dark:bg-[#14261C]/90 p-3 flex flex-col min-h-[300px] md:min-h-[460px] transition-colors ${
        isOver ? dropRing : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-neutral-200/80 dark:border-[#243E2F]">
        <div className="min-w-0">
          <h3 className={`text-sm font-bold tracking-tight ${accentText}`}>{title}</h3>
          <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5 truncate">
            {subtitle}
          </p>
        </div>
        <span className="font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded-md bg-white dark:bg-[#1B3124] border border-neutral-200 dark:border-[#2D4D3B] text-neutral-800 dark:text-slate-100 shrink-0">
          {orders.length}
        </span>
      </div>

      <div className="flex-1 space-y-3">
        {orders.length === 0 ? (
          <div className="h-36 md:h-44 rounded-lg border border-dashed border-neutral-300 dark:border-[#2D4D3B] flex flex-col items-center justify-center text-center px-4 text-xs text-neutral-500 dark:text-slate-400">
            <Coffee className="w-5 h-5 mb-1.5 opacity-60" />
            <span>Belum ada antrian di tahap ini.</span>
          </div>
        ) : (
          orders.map((order) => (
            <DraggableKdsCard
              key={order.id}
              order={order}
              nowMs={nowMs}
              unreadCount={unreadMap[order.id] || 0}
              stationFilter={stationFilter}
              productCategoryMap={productCategoryMap}
              busyOrderId={busyOrderId}
              onOpenOrder={onOpenOrder}
              onPrintTicket={onPrintTicket}
              onAction={onAction}
            />
          ))
        )}
      </div>
    </section>
  );
};

export const KdsOrdersBoard: React.FC<KdsOrdersBoardWithTableProps> = ({
  orders,
  products,
  storeConfig,
  loadingOrders,
  kdsDark,
  onToggleKdsDark,
  focusMode = false,
  onToggleFocusMode,
  channelFilter,
  onChannelFilterChange,
  searchQuery,
  onSearchQueryChange,
  onOpenPos,
  onOpenOrder,
  onUpdateOrder,
  tableContent,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return window.localStorage.getItem('koji_orders_view_mode') === 'table'
        ? 'table'
        : 'pipeline';
    } catch {
      return 'pipeline';
    }
  });
  const [stationFilter, setStationFilter] = useState<StationFilter>('all');
  const [mobileStage, setMobileStage] = useState<'all' | PipelineStatus>('all');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<HistoryStatusFilter>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const handlePrintTicket = (order: KojiOrder) => {
    printKitchenTicket(order, storeConfig, products, loadThermalPaperWidth(), stationFilter);
  };

  // Unread chat counts across active queue
  const [latestCustomerMsgsMap, setLatestCustomerMsgsMap] = useState<Record<string, number[]>>({});
  const [readTick, setReadTick] = useState(0);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } })
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('koji_orders_view_mode', viewMode);
    } catch {
      // ignore storage failure
    }
  }, [viewMode]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleReadSync = () => setReadTick((n) => n + 1);
    window.addEventListener('koji-kds-chat-read', handleReadSync);
    window.addEventListener('storage', handleReadSync);
    return () => {
      window.removeEventListener('koji-kds-chat-read', handleReadSync);
      window.removeEventListener('storage', handleReadSync);
    };
  }, []);

  const productCategoryMap = useMemo(() => {
    const map = new Map<string, ProductCategory>();
    for (const p of products) {
      map.set(p.id, p.category);
    }
    return map;
  }, [products]);

  const activeQueueIdsKey = useMemo(() => {
    return orders
      .filter((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready')
      .slice(0, 30)
      .map((o) => o.id)
      .join(',');
  }, [orders]);

  useEffect(() => {
    if (!activeQueueIdsKey) {
      setLatestCustomerMsgsMap({});
      return;
    }
    const ids = activeQueueIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((orderId) => {
      const q = query(
        collection(db, 'orders', orderId, 'messages'),
        orderBy('createdAt', 'asc')
      );
      return onSnapshot(
        q,
        (snap) => {
          const customerTimestamps: number[] = [];
          snap.docs.forEach((d) => {
            const data = d.data() as {
              senderRole?: string;
              createdAt?: { seconds: number; nanoseconds: number } | Date | null;
            };
            if (data.senderRole === 'customer') {
              const ts = getFirestoreTimestampMs(data.createdAt);
              customerTimestamps.push(ts || Date.now());
            }
          });
          setLatestCustomerMsgsMap((prev) => ({
            ...prev,
            [orderId]: customerTimestamps,
          }));
        },
        () => {
          // Ignore transient chat subscription errors on closed/deleted docs
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeQueueIdsKey]);

  const unreadMap = useMemo(() => {
    const out: Record<string, number> = {};
    void readTick;
    for (const [orderId, timestamps] of Object.entries(latestCustomerMsgsMap)) {
      const readAt = getKdsReadTimestamp(orderId);
      const count = timestamps.filter((ts) => ts > readAt).length;
      if (count > 0) {
        out[orderId] = count;
      }
    }
    return out;
  }, [latestCustomerMsgsMap, readTick]);

  const filteredPipelineOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status !== 'pending' && o.status !== 'preparing' && o.status !== 'ready') {
        return false;
      }
      if (channelFilter !== 'all' && o.orderChannel !== channelFilter) return false;
      if (stationFilter !== 'all') {
        const st = getOrderStations(o, productCategoryMap);
        if (stationFilter === 'bar' && !st.hasBar) return false;
        if (stationFilter === 'kitchen' && !st.hasKitchen) return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.tableOrAddress.toLowerCase().includes(q) ||
        (o.orderChannel || '').toLowerCase().includes(q)
      );
    });
  }, [orders, channelFilter, stationFilter, searchQuery, productCategoryMap]);

  const columnOrders = useMemo(() => {
    const byStatus: Record<PipelineStatus, KojiOrder[]> = {
      pending: [],
      preparing: [],
      ready: [],
    };
    for (const o of filteredPipelineOrders) {
      if (o.status === 'pending' || o.status === 'preparing' || o.status === 'ready') {
        byStatus[o.status].push(o);
      }
    }
    // Sort FIFO (oldest first) within each KDS column so urgent orders stay on top
    (Object.keys(byStatus) as PipelineStatus[]).forEach((st) => {
      byStatus[st].sort(
        (a, b) => getFirestoreTimestampMs(a.createdAt) - getFirestoreTimestampMs(b.createdAt)
      );
    });
    return byStatus;
  }, [filteredPipelineOrders]);

  const historyOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status !== 'completed' && o.status !== 'cancelled') return false;
      if (historyStatusFilter !== 'all' && o.status !== historyStatusFilter) return false;
      if (channelFilter !== 'all' && o.orderChannel !== channelFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.tableOrAddress.toLowerCase().includes(q)
      );
    });
  }, [orders, historyStatusFilter, channelFilter, searchQuery]);

  const totalCompletedOrCancelled = useMemo(
    () => orders.filter((o) => o.status === 'completed' || o.status === 'cancelled').length,
    [orders]
  );

  const activeDragOrder = useMemo(
    () => (activeDragId ? orders.find((o) => o.id === activeDragId) || null : null),
    [activeDragId, orders]
  );

  const handleCardAction = async (
    order: KojiOrder,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus; confirmToPos?: boolean }
  ) => {
    if (busyOrderId) return;
    setBusyOrderId(order.id);
    try {
      await onUpdateOrder(order, patch);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;
    const targetStatus = String(over.id) as PipelineStatus;
    if (
      targetStatus !== 'pending' &&
      targetStatus !== 'preparing' &&
      targetStatus !== 'ready'
    ) {
      return;
    }
    const draggedOrder = orders.find((o) => o.id === String(active.id));
    if (!draggedOrder || draggedOrder.status === targetStatus) return;

    await handleCardAction(draggedOrder, {
      status: targetStatus,
      ...(draggedOrder.status === 'pending' && targetStatus !== 'pending'
        ? { confirmToPos: true }
        : {}),
    });
  };

  return (
    <div className={kdsDark ? 'dark' : ''}>
      <div className="rounded-2xl border border-neutral-200 dark:border-[#243E2F] bg-white dark:bg-[#0D1912] text-neutral-900 dark:text-slate-100 p-4 sm:p-5 space-y-4 transition-colors">
        {/* KDS Control Toolbar */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* View Switcher */}
              <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 dark:bg-[#14261C] border border-neutral-200 dark:border-[#243E2F]">
                <button
                  type="button"
                  onClick={() => setViewMode('pipeline')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    viewMode === 'pipeline'
                      ? 'bg-[#14261C] dark:bg-emerald-600 text-white shadow-xs'
                      : 'text-neutral-600 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <KanbanSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Pipeline KDS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[#14261C] dark:bg-emerald-600 text-white shadow-xs'
                      : 'text-neutral-600 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <TableProperties className="w-3.5 h-3.5 shrink-0" />
                  <span>Tabel</span>
                </button>
              </div>

              {/* Station Filter */}
              {viewMode === 'pipeline' && (
                <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 dark:bg-[#14261C] border border-neutral-200 dark:border-[#243E2F]">
                  {(
                    [
                      { id: 'all', label: 'Semua Station' },
                      { id: 'bar', label: 'Bar' },
                      { id: 'kitchen', label: 'Dapur' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStationFilter(st.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        stationFilter === st.id
                          ? 'bg-white dark:bg-[#1B3124] text-neutral-900 dark:text-slate-100 shadow-xs'
                          : 'text-neutral-600 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleKdsDark}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-neutral-50 dark:bg-[#14261C] text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-[#233E2E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title={kdsDark ? 'Ganti ke KDS Terang' : 'Ganti ke KDS Gelap'}
              >
                {kdsDark ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>KDS Terang</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0" />
                    <span>KDS Gelap</span>
                  </>
                )}
              </button>

              {onToggleFocusMode && (
                <button
                  type="button"
                  onClick={onToggleFocusMode}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-neutral-50 dark:bg-[#14261C] text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-[#233E2E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  title={focusMode ? 'Tampilkan sidebar & header' : 'Layar penuh fokus barista'}
                >
                  {focusMode ? (
                    <>
                      <Minimize2 className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Keluar Fokus</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Mode Fokus</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-neutral-50 dark:bg-[#14261C] text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-[#233E2E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <History className="w-4 h-4 shrink-0" />
                <span>Riwayat</span>
                <span className="font-mono text-[11px] font-bold tabular-nums text-neutral-500 dark:text-slate-400">
                  ({totalCompletedOrCancelled})
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenPos}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MonitorCheck className="w-4 h-4 shrink-0" />
                <span>Buka Kasir POS</span>
              </button>
            </div>
          </div>

          {viewMode === 'pipeline' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-neutral-100 dark:border-[#243E2F]">
              <div className="text-xs text-neutral-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span>
                  Antrian Aktif:{' '}
                  <strong className="font-mono tabular-nums text-neutral-900 dark:text-slate-100">
                    {filteredPipelineOrders.length}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Outlet:{' '}
                  <strong
                    className={
                      storeConfig.isOpen
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }
                  >
                    {storeConfig.isOpen ? 'Buka' : 'Tutup'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Seret kartu antar kolom atau tekan aksi cepat</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={channelFilter}
                  onChange={(e) => onChannelFilterChange(e.target.value as 'all' | OrderChannel)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-white dark:bg-[#14261C] text-neutral-800 dark:text-slate-100 text-xs font-medium"
                >
                  <option value="all">Semua Channel</option>
                  {ORDER_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                    placeholder="Cari order / pelanggan / meja..."
                    className="min-h-[40px] pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-[#2D4D3B] bg-white dark:bg-[#14261C] text-neutral-900 dark:text-slate-100 text-xs w-56 focus:outline-none focus:border-[#14261C] dark:focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Main Content: Pipeline KDS vs Legacy Table View */}
        {viewMode === 'table' ? (
          <div className="text-neutral-900">{tableContent}</div>
        ) : loadingOrders ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PIPELINE_COLUMNS.map((col) => (
              <div
                key={col.status}
                className="rounded-xl border border-neutral-200 dark:border-[#243E2F] bg-neutral-100/80 dark:bg-[#14261C]/90 p-3 h-[460px] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
          >
            {/* Mobile quick stage switcher (< md) so baristas don't scroll 3 stacked columns */}
            <div className="md:hidden grid grid-cols-4 gap-1.5 mb-3">
              {(
                [
                  { id: 'all', label: 'Semua', count: filteredPipelineOrders.length },
                  { id: 'pending', label: 'Antri', count: columnOrders.pending.length },
                  { id: 'preparing', label: 'Racik', count: columnOrders.preparing.length },
                  { id: 'ready', label: 'Siap', count: columnOrders.ready.length },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setMobileStage(st.id)}
                  className={`min-h-[42px] px-2 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center leading-tight border cursor-pointer transition-colors ${
                    mobileStage === st.id
                      ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C] dark:bg-emerald-600 dark:border-emerald-600'
                      : 'bg-neutral-50 text-neutral-700 border-neutral-200 dark:bg-[#14261C] dark:text-slate-300 dark:border-[#243E2F]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-80">{st.count}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              {PIPELINE_COLUMNS.map((col) => {
                const hiddenOnMobile = mobileStage !== 'all' && mobileStage !== col.status;
                return (
                  <div key={col.status} className={hiddenOnMobile ? 'hidden md:block' : 'block'}>
                    <DroppableKdsColumn
                      status={col.status}
                      title={col.title}
                      subtitle={col.subtitle}
                      accentText={col.accentText}
                      dropRing={col.dropRing}
                      orders={columnOrders[col.status]}
                      nowMs={nowMs}
                      unreadMap={unreadMap}
                      stationFilter={stationFilter}
                      productCategoryMap={productCategoryMap}
                      busyOrderId={busyOrderId}
                      onOpenOrder={onOpenOrder}
                      onPrintTicket={handlePrintTicket}
                      onAction={handleCardAction}
                    />
                  </div>
                );
              })}
            </div>

            <DragOverlay dropAnimation={null}>
              {activeDragOrder ? (
                <div className="w-[320px] max-w-[90vw]">
                  <KdsTicketCardContent
                    order={activeDragOrder}
                    nowMs={nowMs}
                    unreadCount={unreadMap[activeDragOrder.id] || 0}
                    stationFilter={stationFilter}
                    productCategoryMap={productCategoryMap}
                    busyOrderId={null}
                    onOpenOrder={onOpenOrder}
                    onPrintTicket={handlePrintTicket}
                    onAction={handleCardAction}
                    isOverlay
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* History Slide-Over Drawer (Completed & Cancelled) */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-[90] flex justify-end bg-black/55 backdrop-blur-[1px]"
          onClick={() => setHistoryOpen(false)}
        >
          <aside
            className="w-full max-w-lg h-full bg-white dark:bg-[#0D1912] text-neutral-900 dark:text-slate-100 border-l border-neutral-200 dark:border-[#243E2F] shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-[#243E2F] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Riwayat Pesanan Selesai &amp; Dibatalkan</h2>
                <p className="text-xs text-neutral-500 dark:text-slate-400">
                  Klik pesanan untuk meninjau rincian nota, alasan batal, atau catatan staf.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-neutral-200 dark:border-[#2D4D3B] hover:bg-neutral-100 dark:hover:bg-[#233E2E] cursor-pointer"
                aria-label="Tutup riwayat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-neutral-200 dark:border-[#243E2F] flex items-center justify-between gap-2">
              <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 dark:bg-[#14261C] border border-neutral-200 dark:border-[#243E2F]">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'completed', label: 'Selesai' },
                    { id: 'cancelled', label: 'Dibatalkan' },
                  ] as const
                ).map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setHistoryStatusFilter(tabItem.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      historyStatusFilter === tabItem.id
                        ? 'bg-white dark:bg-[#1B3124] text-neutral-900 dark:text-slate-100 shadow-xs'
                        : 'text-neutral-600 dark:text-slate-400'
                    }`}
                  >
                    {tabItem.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-xs tabular-nums text-neutral-500 dark:text-slate-400">
                {historyOrders.length} order
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {historyOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-neutral-500 dark:text-slate-400">
                  Belum ada riwayat pesanan selesai atau dibatalkan.
                </div>
              ) : (
                historyOrders.map((ord) => {
                  const isCancelled = ord.status === 'cancelled';
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => onOpenOrder(ord, 'detail')}
                      className="w-full text-left rounded-xl border border-neutral-200 dark:border-[#243E2F] bg-neutral-50/70 dark:bg-[#14261C] hover:bg-neutral-100 dark:hover:bg-[#233E2E] p-3.5 space-y-1.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-xs text-neutral-900 dark:text-slate-100 tabular-nums">
                            {ord.orderNumber}
                          </span>
                          <span
                            className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                              isCancelled
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {isCancelled ? (
                              <>
                                <Ban className="w-3 h-3" />
                                <span>Dibatalkan</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Selesai</span>
                              </>
                            )}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums text-neutral-900 dark:text-slate-100">
                          {formatIDR(ord.total)}
                        </span>
                      </div>

                      <div className="text-xs text-neutral-700 dark:text-slate-300 truncate">
                        {ord.customerName} · {ord.orderChannel || ord.orderType} · {ord.tableOrAddress}
                      </div>

                      <div className="text-[11px] text-neutral-500 dark:text-slate-400 truncate">
                        {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')} ·{' '}
                        {formatKojiDateTime(ord.createdAt)}
                      </div>

                      {isCancelled && ord.cancelReason && (
                        <div className="text-[11px] text-red-700 dark:text-red-300 pt-0.5">
                          Alasan: {ord.cancelReason}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
