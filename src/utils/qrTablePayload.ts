import { TABLE_AREAS, type QrTable, type TableArea } from '../data/kojiOpsData';

export function normalizeTableCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidTableCode(code: string): boolean {
  const norm = normalizeTableCode(code);
  return norm.length >= 1 && norm.length <= 20 && /^[A-Z0-9_-]+$/.test(norm);
}

export function tableChoiceValue(table: Pick<QrTable, 'tableCode' | 'label' | 'area'>): string {
  const code = normalizeTableCode(table.tableCode);
  return `${code} · ${table.label} (${table.area})`;
}

export function resolveTablePrefill(
  tables: QrTable[],
  rawPrefill: string | null | undefined
): { kind: 'none' } | { kind: 'missing'; tableCode: string } | { kind: 'ok'; tableCode: string; choice: string } {
  if (!rawPrefill || !rawPrefill.trim()) return { kind: 'none' };
  const norm = normalizeTableCode(rawPrefill);
  const found = tables.find(
    (t) =>
      normalizeTableCode(t.tableCode) === norm ||
      normalizeTableCode(t.id) === norm
  );
  if (!found) {
    return { kind: 'missing', tableCode: norm };
  }
  return {
    kind: 'ok',
    tableCode: found.tableCode,
    choice: tableChoiceValue(found),
  };
}

export function scopeQrTables(tables: QrTable[], branchId?: string): QrTable[] {
  if (!branchId) return tables;
  const scoped = tables.filter((t) => !t.branchId || t.branchId === branchId);
  return scoped.length > 0 ? scoped : tables;
}

export function buildQrTablePayload(
  input: {
    id?: string;
    tableCode: string;
    label: string;
    area: TableArea;
    branchId?: string;
    capacity?: number;
    active: boolean;
    updatedAt: unknown;
  },
  defaultBranchId = 'koji-malang-griya'
) {
  const tableCode = normalizeTableCode(input.tableCode).slice(0, 20) || 'A01';
  const id = (input.id || `tbl-${tableCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`).slice(0, 64);
  const safeArea: TableArea = TABLE_AREAS.includes(input.area) ? input.area : 'Indoor AC';
  const capacityNum = Math.max(1, Math.min(20, Math.round(Number(input.capacity || 4))));

  return {
    id,
    tableCode,
    label: String(input.label || `Meja ${tableCode}`).trim().slice(0, 40) || `Meja ${tableCode}`,
    area: safeArea,
    branchId: String(input.branchId || defaultBranchId).trim().slice(0, 64),
    capacity: capacityNum,
    active: Boolean(input.active),
    updatedAt: input.updatedAt,
  };
}
