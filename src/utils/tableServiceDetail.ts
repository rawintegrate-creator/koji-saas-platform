import {
  TABLE_SERVICE_OPTIONS,
  type TableServiceRequest,
  type TableServiceRequestType,
} from '../data/kojiGrowthData';

export const SERVICE_NOTE_MAX = 200;

export const SERVICE_NOTE_PLACEHOLDER: Record<TableServiceRequestType, string> = {
  water: 'Contoh: 2 gelas air dingin / hangat...',
  tissue: 'Contoh: tisu kering + tisu basah...',
  sugar: 'Contoh: gula cair 2 sachet & sedotan...',
  cutlery: 'Contoh: sendok & garpu 2 set...',
  barista: 'Contoh: mau tanya beans single-origin V60...',
  bill: 'Contoh: bayar QRIS di meja atau pisah bill...',
  cleaning: 'Contoh: gelas kosong & lap meja...',
  assistance: 'Tuliskan bantuan yang dibutuhkan...',
  facility: 'Contoh: stopkontak meja tidak menyala / Wi-Fi lambat...',
};

export function serviceTypeLabel(
  typeOrReq: TableServiceRequestType | Pick<TableServiceRequest, 'requestType' | 'label'>
): string {
  if (typeof typeOrReq === 'object') {
    if (typeOrReq.label) return typeOrReq.label;
    const found = TABLE_SERVICE_OPTIONS.find((opt) => opt.type === typeOrReq.requestType);
    return found ? found.label : typeOrReq.requestType;
  }
  const found = TABLE_SERVICE_OPTIONS.find((opt) => opt.type === typeOrReq);
  return found ? found.label : typeOrReq;
}

export function serviceNoteHint(type: TableServiceRequestType): string {
  const found = TABLE_SERVICE_OPTIONS.find((opt) => opt.type === type);
  return found ? found.description : 'Tuliskan detail tambahan bila perlu.';
}

export function serviceRequestDetail(
  req: Pick<TableServiceRequest, 'requestType' | 'label' | 'note'>
): {
  title: string;
  subtitle: string;
  hasNote: boolean;
  description: string;
  note: string;
  isKnownType: boolean;
} {
  const found = TABLE_SERVICE_OPTIONS.find((opt) => opt.type === req.requestType);
  const title = req.label || (found ? found.label : req.requestType);
  const description = found ? found.description : '';
  const note = String(req.note || '').trim();
  return {
    title,
    subtitle: note || description || 'Tuliskan detail tambahan bila perlu.',
    hasNote: Boolean(note),
    description,
    note,
    isKnownType: Boolean(found),
  };
}
