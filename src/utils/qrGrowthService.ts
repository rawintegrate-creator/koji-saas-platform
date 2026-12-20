import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { QrTable } from '../data/kojiOpsData';
import type {
  GrowthEventType,
  MarketingCampaign,
  QrEntry,
  QrEntryType,
  TableServiceRequestType,
} from '../data/kojiGrowthData';
import { serviceTypeLabel } from './tableServiceDetail';

export interface ResolvedQrContext {
  qrId: string;
  qrType: 'table' | 'public' | 'wifi' | 'campaign' | 'direct';
  branchId: string;
  tableCode: string;
  tableLabel: string;
  tableArea: string;
  verifiedTable: boolean;
  campaignId: string;
  source: string;
  destinationTab: string;
  warning?: string;
}

export function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'visitor-ssr';
  try {
    const key = 'koji_visitor_id';
    let id = window.localStorage.getItem(key);
    if (!id) {
      id = `vis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `vis-${Date.now().toString(36)}`;
  }
}

export function resolveQrContext(params: {
  search: string;
  tables: QrTable[];
  qrEntries: QrEntry[];
  campaigns?: MarketingCampaign[];
  defaultBranchId?: string;
}): ResolvedQrContext {
  const sp = new URLSearchParams(params.search || '');
  const meja = (sp.get('meja') || '').trim().toUpperCase();
  const qr = (sp.get('qr') || '').trim().toLowerCase();
  const branchId = (sp.get('branch') || params.defaultBranchId || 'koji-malang-griya').trim();
  const campaignParam = (sp.get('campaign') || '').trim();
  const sourceParam = (sp.get('source') || '').trim();

  if (meja) {
    const found = params.tables.find((t) => t.tableCode.toUpperCase() === meja);
    return {
      qrId: found ? found.id : `tbl-${meja.toLowerCase()}`,
      qrType: 'table',
      branchId: found?.branchId || branchId,
      tableCode: meja,
      tableLabel: found?.label || `Meja ${meja}`,
      tableArea: found?.area || 'Indoor AC',
      verifiedTable: Boolean(found && found.active),
      campaignId: campaignParam,
      source: sourceParam || 'table_tent',
      destinationTab: 'welcome',
      warning: found && !found.active ? `Meja ${meja} sedang dinonaktifkan sementara.` : undefined,
    };
  }

  if (qr) {
    const entry = params.qrEntries.find((e) => e.slug.toLowerCase() === qr || e.id.toLowerCase() === qr);
    const qrType: QrEntryType =
      entry?.qrType || (qr === 'wifi' ? 'wifi' : qr === 'campaign' ? 'campaign' : 'public');
    return {
      qrId: entry?.id || `qr-${qr}`,
      qrType,
      branchId: entry?.branchId || branchId,
      tableCode: entry?.tableCode || '',
      tableLabel: entry?.title || 'KOJI SPACE',
      tableArea: entry?.zone || 'Griya Shanta',
      verifiedTable: false,
      campaignId: campaignParam || entry?.campaignId || '',
      source: sourceParam || entry?.source || qr,
      destinationTab: entry?.destinationTab || (qr === 'wifi' ? 'wifi' : 'welcome'),
    };
  }

  return {
    qrId: 'direct',
    qrType: 'direct',
    branchId,
    tableCode: '',
    tableLabel: 'KOJI SPACE',
    tableArea: 'Griya Shanta',
    verifiedTable: false,
    campaignId: campaignParam,
    source: sourceParam || 'direct',
    destinationTab: 'welcome',
  };
}

export async function trackGrowthEvent(params: {
  eventType: GrowthEventType;
  qrContext?: ResolvedQrContext | null;
  userId?: string;
  productId?: string;
  orderId?: string;
  amountIdr?: number;
}): Promise<void> {
  const id = `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const d = new Date();
  const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ctx = params.qrContext;
  try {
    await setDoc(doc(db, 'growthEvents', id), {
      id,
      eventType: params.eventType,
      visitorId: getOrCreateVisitorId(),
      userId: params.userId || getOrCreateVisitorId(),
      branchId: ctx?.branchId || 'koji-malang-griya',
      qrId: ctx?.qrId || 'direct',
      qrType: ctx?.qrType || 'direct',
      campaignId: ctx?.campaignId || '',
      source: ctx?.source || 'direct',
      tableCode: ctx?.tableCode || '',
      productId: params.productId || '',
      orderId: params.orderId || '',
      amountIdr: Math.max(0, Math.round(params.amountIdr || 0)),
      dateKey,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function createTableServiceRequest(params: {
  userId?: string;
  customerName: string;
  branchId: string;
  tableCode: string;
  orderId?: string;
  orderNumber?: string;
  requestType: TableServiceRequestType;
  note?: string;
  qrContext?: ResolvedQrContext | null;
}): Promise<string> {
  const id = `srv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'tableServiceRequests', id), {
    id,
    userId: params.userId || getOrCreateVisitorId(),
    visitorId: getOrCreateVisitorId(),
    customerName: (params.customerName || 'Tamu Koji').trim().slice(0, 80),
    branchId: (params.branchId || params.qrContext?.branchId || 'koji-malang-griya').trim().slice(0, 64),
    tableCode: (params.tableCode || '').trim().toUpperCase().slice(0, 20),
    orderId: (params.orderId || '').trim().slice(0, 128),
    orderNumber: (params.orderNumber || '').trim().slice(0, 32),
    requestType: params.requestType,
    label: serviceTypeLabel(params.requestType).slice(0, 60),
    note: (params.note || '').trim().slice(0, 200),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}
