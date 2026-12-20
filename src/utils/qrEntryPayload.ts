import type { QrEntry, QrEntryDestination, QrEntryType } from '../data/kojiGrowthData';

export const QR_ENTRY_TYPES: QrEntryType[] = ['public', 'wifi', 'table', 'campaign'];

export const QR_ENTRY_DESTINATIONS: QrEntryDestination[] = [
  'welcome',
  'catalog',
  'bundle',
  'wifi',
  'member',
  'menu3d',
];

export type QrEntryDraft = Omit<QrEntry, 'updatedAt'>;

export function normalizeQrEntryDraft(
  draft: Partial<QrEntryDraft>,
  defaultBranchId = 'koji-malang-griya'
): QrEntryDraft {
  const slugBase = String(draft.slug || draft.title || 'qr-koji')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'qr-koji';

  const id = String(draft.id || `qr-${slugBase}`)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 64) || 'qr-koji';

  const qrType: QrEntryType =
    draft.qrType && ['public', 'wifi', 'table', 'campaign'].includes(draft.qrType)
      ? draft.qrType
      : 'public';

  const destinationTab: QrEntryDestination =
    draft.destinationTab &&
    ['welcome', 'catalog', 'bundle', 'wifi', 'member', 'menu3d'].includes(draft.destinationTab)
      ? draft.destinationTab
      : 'welcome';

  return {
    id,
    slug: slugBase,
    qrType,
    title: String(draft.title || 'QR Entry Koji').trim().slice(0, 80) || 'QR Entry Koji',
    subtitle: String(draft.subtitle || '').trim().slice(0, 160),
    branchId: String(draft.branchId || defaultBranchId).trim().slice(0, 64) || defaultBranchId,
    zone: String(draft.zone || 'Outlet').trim().slice(0, 64),
    tableCode: String(draft.tableCode || '').trim().toUpperCase().slice(0, 20),
    campaignId: String(draft.campaignId || '').trim().slice(0, 64),
    source: String(draft.source || slugBase).trim().slice(0, 64),
    destinationTab,
    active: draft.active !== false,
  };
}

export function validateQrEntryDraft(draft: QrEntryDraft): string | null {
  if (!draft.id || !/^[a-zA-Z0-9_-]+$/.test(draft.id)) {
    return 'ID QR hanya boleh berisi huruf, angka, garis bawah, atau strip.';
  }
  if (!draft.slug) return 'Slug QR wajib diisi.';
  if (!draft.title) return 'Judul QR wajib diisi.';
  if (!draft.branchId) return 'Branch ID wajib diisi.';
  if (draft.qrType === 'table' && !draft.tableCode) {
    return 'QR bertipe Table wajib memiliki Table Code.';
  }
  return null;
}
