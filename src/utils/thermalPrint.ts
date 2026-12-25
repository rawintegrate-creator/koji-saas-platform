import {
  KojiOrder,
  KojiProduct,
  ProductCategory,
  StoreConfig,
  formatIDR,
  formatKojiDateTime,
} from '../data/kojiOpsData';

export type ThermalPaperWidth = '58mm' | '80mm';

const KITCHEN_CATEGORIES = new Set<ProductCategory>(['Snack', 'Main Course']);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSavedPaperWidth(): ThermalPaperWidth {
  try {
    const val = window.localStorage.getItem('koji_thermal_width');
    return val === '80mm' ? '80mm' : '58mm';
  } catch {
    return '58mm';
  }
}

export function saveThermalPaperWidth(width: ThermalPaperWidth): void {
  try {
    window.localStorage.setItem('koji_thermal_width', width);
  } catch {
    // ignore storage errors
  }
}

export function loadThermalPaperWidth(): ThermalPaperWidth {
  return getSavedPaperWidth();
}

/**
 * Prints self-contained HTML inside a hidden iframe so it works safely inside
 * embedded iframes without window.open popups and isolates @page sizing.
 */
function printHtmlInIframe(html: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const existing = document.getElementById('koji-silent-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'koji-silent-print-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // print dialog may be blocked in headless browsers
      }
      window.setTimeout(() => {
        iframe.remove();
      }, 1500);
    }, 180);

    return true;
  } catch {
    return false;
  }
}

export function printThermalReceipt(
  order: KojiOrder,
  storeConfig: StoreConfig,
  paperWidth: ThermalPaperWidth = getSavedPaperWidth(),
  cashierName?: string
): boolean {
  const widthCss = paperWidth === '80mm' ? '80mm' : '58mm';
  const bodyWidth = paperWidth === '80mm' ? '72mm' : '50mm';
  const fontSize = paperWidth === '80mm' ? '12px' : '10.5px';

  const itemRows = order.items
    .map(
      (it) => `
      <div class="row">
        <div class="item-name">${escapeHtml(it.qty)}x ${escapeHtml(it.name)}${
          it.variant ? `<div class="muted">${escapeHtml(it.variant)}</div>` : ''
        }</div>
        <div class="num">${escapeHtml(formatIDR(it.price * it.qty))}</div>
      </div>`
    )
    .join('');

  const discountRows = [
    (order.bundleDiscount || 0) > 0
      ? `<div class="row"><span>Diskon Bundle</span><span class="num">-${escapeHtml(formatIDR(order.bundleDiscount || 0))}</span></div>`
      : '',
    (order.tierDiscountApplied || 0) > 0
      ? `<div class="row"><span>Benefit Tier</span><span class="num">-${escapeHtml(formatIDR(order.tierDiscountApplied || 0))}</span></div>`
      : '',
    (order.appliedVoucherDiscount || 0) > 0
      ? `<div class="row"><span>Voucher Member</span><span class="num">-${escapeHtml(formatIDR(order.appliedVoucherDiscount || 0))}</span></div>`
      : '',
    order.discount > 0 &&
    !(order.bundleDiscount || order.tierDiscountApplied || order.appliedVoucherDiscount)
      ? `<div class="row"><span>Diskon</span><span class="num">-${escapeHtml(formatIDR(order.discount))}</span></div>`
      : '',
  ].join('');

  const cashRows =
    order.paymentMethod === 'Tunai' && order.cashTendered !== undefined
      ? `<div class="row"><span>Tunai</span><span class="num">${escapeHtml(formatIDR(order.cashTendered))}</span></div>
         <div class="row bold"><span>Kembalian</span><span class="num">${escapeHtml(formatIDR(order.changeAmount || 0))}</span></div>`
      : '';

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Struk ${escapeHtml(order.orderNumber)}</title>
<style>
  @page { size: ${widthCss} auto; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0 auto;
    padding: 4mm 3mm 8mm;
    width: ${bodyWidth};
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: ${fontSize};
    line-height: 1.35;
    color: #000;
    background: #fff;
  }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .store { font-size: ${paperWidth === '80mm' ? '15px' : '13px'}; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; }
  .muted { font-size: 0.88em; color: #333; }
  .hr { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; align-items: flex-start; }
  .item-name { flex: 1; word-break: break-word; }
  .num { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .total { font-size: 1.18em; font-weight: 800; border-top: 1px solid #000; padding-top: 4px; margin-top: 4px; }
  .note { border: 1px solid #000; padding: 3px 4px; margin: 5px 0; font-size: 0.9em; }
  .wifi { margin-top: 6px; font-size: 0.86em; }
</style>
</head>
<body>
  <div class="center">
    <div class="store">${escapeHtml(storeConfig.storeName || 'KOJI SPACE')}</div>
    <div class="muted">${escapeHtml(storeConfig.address || '')}</div>
    ${storeConfig.phone ? `<div class="muted">${escapeHtml(storeConfig.phone)}</div>` : ''}
  </div>
  <div class="hr"></div>
  <div class="row"><span>No. Order</span><span class="bold num">${escapeHtml(order.orderNumber)}</span></div>
  <div class="row"><span>Waktu</span><span class="num">${escapeHtml(formatKojiDateTime(order.createdAt))}</span></div>
  <div class="row"><span>Pelanggan</span><span>${escapeHtml(order.customerName)}</span></div>
  <div class="row"><span>Channel</span><span>${escapeHtml(order.orderChannel || order.orderType)}</span></div>
  <div class="row"><span>Meja/Tujuan</span><span>${escapeHtml(order.tableOrAddress)}</span></div>
  ${cashierName ? `<div class="row"><span>Kasir</span><span>${escapeHtml(cashierName)}</span></div>` : ''}
  <div class="hr"></div>
  ${itemRows}
  ${order.notes ? `<div class="note"><span class="bold">Catatan:</span> ${escapeHtml(order.notes)}</div>` : ''}
  <div class="hr"></div>
  <div class="row"><span>Subtotal</span><span class="num">${escapeHtml(formatIDR(order.subtotal))}</span></div>
  ${discountRows}
  <div class="row total"><span>TOTAL</span><span class="num">${escapeHtml(formatIDR(order.total))}</span></div>
  <div class="row"><span>${escapeHtml(order.paymentMethod || 'QRIS')}</span><span class="bold">${
    order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM BAYAR'
  }</span></div>
  ${cashRows}
  <div class="hr"></div>
  <div class="center">
    <div class="bold">Terima kasih!</div>
    <div class="muted">${escapeHtml(storeConfig.tagline || '')}</div>
    ${
      storeConfig.wifiSsid
        ? `<div class="wifi">Wi-Fi: <b>${escapeHtml(storeConfig.wifiSsid)}</b>${
            storeConfig.wifiPassword ? ` · PW: <b>${escapeHtml(storeConfig.wifiPassword)}</b>` : ''
          }</div>`
        : ''
    }
  </div>
</body>
</html>`;

  return printHtmlInIframe(html);
}

export function printKitchenTicket(
  order: KojiOrder,
  storeConfig: StoreConfig,
  products: KojiProduct[],
  paperWidth: ThermalPaperWidth = getSavedPaperWidth(),
  station: 'all' | 'bar' | 'kitchen' = 'all'
): boolean {
  const widthCss = paperWidth === '80mm' ? '80mm' : '58mm';
  const bodyWidth = paperWidth === '80mm' ? '72mm' : '50mm';

  const catMap = new Map<string, ProductCategory>();
  for (const p of products) catMap.set(p.id, p.category);

  const items = order.items.filter((it) => {
    if (station === 'all') return true;
    const cat = catMap.get(it.productId);
    const isKitchen = cat ? KITCHEN_CATEGORIES.has(cat) : false;
    return station === 'kitchen' ? isKitchen : !isKitchen;
  });

  if (items.length === 0) return false;

  const stationLabel =
    station === 'bar' ? 'TIKET BAR' : station === 'kitchen' ? 'TIKET DAPUR' : 'TIKET BAR / DAPUR';

  const itemRows = items
    .map((it) => {
      const cat = catMap.get(it.productId);
      const isKitchen = cat ? KITCHEN_CATEGORIES.has(cat) : false;
      return `<div class="item">
        <div class="qty">${escapeHtml(it.qty)}×</div>
        <div class="detail">
          <div class="name">${escapeHtml(it.name)}</div>
          ${it.variant ? `<div class="variant">▸ ${escapeHtml(it.variant)}</div>` : ''}
          ${station === 'all' ? `<div class="tag">[${isKitchen ? 'DAPUR' : 'BAR'}]</div>` : ''}
        </div>
      </div>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Tiket ${escapeHtml(order.orderNumber)}</title>
<style>
  @page { size: ${widthCss} auto; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0 auto;
    padding: 4mm 3mm 8mm;
    width: ${bodyWidth};
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: ${paperWidth === '80mm' ? '13px' : '11.5px'};
    line-height: 1.3;
    color: #000;
    background: #fff;
  }
  .banner {
    text-align: center;
    background: #000;
    color: #fff;
    padding: 4px 2px;
    font-weight: 800;
    font-size: 1.05em;
    letter-spacing: 0.08em;
  }
  .order-no {
    text-align: center;
    font-size: 1.9em;
    font-weight: 900;
    margin: 6px 0 2px;
    letter-spacing: 0.02em;
  }
  .meta { text-align: center; font-size: 0.9em; margin-bottom: 4px; }
  .table {
    text-align: center;
    font-size: 1.15em;
    font-weight: 800;
    border: 1.5px solid #000;
    padding: 3px 4px;
    margin: 5px 0;
  }
  .hr { border-top: 1.5px dashed #000; margin: 6px 0; }
  .item { display: flex; gap: 6px; padding: 4px 0; border-bottom: 1px dotted #666; align-items: flex-start; }
  .qty { font-size: 1.35em; font-weight: 900; min-width: 28px; }
  .detail { flex: 1; }
  .name { font-size: 1.12em; font-weight: 800; }
  .variant { font-size: 0.95em; font-weight: 700; margin-top: 1px; }
  .tag { font-size: 0.78em; margin-top: 1px; }
  .note {
    margin-top: 6px;
    padding: 4px 5px;
    border: 2px solid #000;
    font-weight: 700;
    font-size: 0.98em;
  }
</style>
</head>
<body>
  <div class="banner">${escapeHtml(stationLabel)}</div>
  <div class="order-no">${escapeHtml(order.orderNumber)}</div>
  <div class="meta">${escapeHtml(storeConfig.storeName || 'KOJI SPACE')} · ${escapeHtml(
    formatKojiDateTime(order.createdAt)
  )}</div>
  <div class="table">${escapeHtml(order.orderChannel || order.orderType)} — ${escapeHtml(
    order.tableOrAddress
  )}</div>
  <div class="meta">Pelanggan: <b>${escapeHtml(order.customerName)}</b></div>
  <div class="hr"></div>
  ${itemRows}
  ${order.notes ? `<div class="note">CATATAN: ${escapeHtml(order.notes)}</div>` : ''}
  <div class="hr"></div>
  <div class="meta">Total item: <b>${items.reduce((s, it) => s + it.qty, 0)}</b></div>
</body>
</html>`;

  return printHtmlInIframe(html);
}

export interface ExecutiveReportPayload {
  storeName: string;
  periodLabel: string;
  generatedAt: string;
  summary: {
    sales: number;
    ordersCount: number;
    cogs: number;
    grossProfit: number;
    grossMarginPct: number;
    purchases: number;
    payrollPaid: number;
    cashIn: number;
    cashOut: number;
    cashBalance: number;
  };
  paymentBreakdown: { method: string; count: number; total: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
}

export function printExecutiveReportPdf(payload: ExecutiveReportPayload): boolean {
  const payRows = payload.paymentBreakdown.length
    ? payload.paymentBreakdown
        .map(
          (p) => `<tr><td>${escapeHtml(p.method)}</td><td class="r">${escapeHtml(
            p.count
          )}</td><td class="r">${escapeHtml(formatIDR(p.total))}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="3" class="muted">Belum ada transaksi pada periode ini.</td></tr>';

  const topRows = payload.topItems.length
    ? payload.topItems
        .map(
          (t, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(t.name)}</td><td class="r">${escapeHtml(
            t.qty
          )}</td><td class="r">${escapeHtml(formatIDR(t.revenue))}</td></tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="muted">Belum ada penjualan produk pada periode ini.</td></tr>';

  const s = payload.summary;
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Laporan ${escapeHtml(payload.storeName)} — ${escapeHtml(payload.periodLabel)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 12px; line-height: 1.45; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #14261C; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { margin: 0; font-size: 20px; letter-spacing: 0.02em; }
  .sub { color: #525252; font-size: 11px; margin-top: 2px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .card { border: 1px solid #d4d4d4; border-radius: 8px; padding: 10px; background: #fafaf9; }
  .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #525252; }
  .val { font-size: 15px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .accent { color: #EA580C; }
  .green { color: #15803d; }
  h2 { font-size: 13px; margin: 16px 0 6px; padding-bottom: 4px; border-bottom: 1px solid #e5e5e5; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11.5px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e5e5e5; }
  th { background: #f5f5f4; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #525252; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .muted { color: #737373; text-align: center; }
  footer { margin-top: 24px; border-top: 1px dashed #a3a3a3; padding-top: 8px; font-size: 10px; color: #737373; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(payload.storeName)} — Laporan Keuangan &amp; Penjualan</h1>
      <div class="sub">Periode: <b>${escapeHtml(payload.periodLabel)}</b> · ${escapeHtml(
        s.ordersCount
      )} transaksi selesai/lunas</div>
    </div>
    <div class="sub">Dicetak: ${escapeHtml(payload.generatedAt)}</div>
  </header>

  <div class="grid">
    <div class="card"><div class="label">Penjualan POS</div><div class="val">${escapeHtml(
      formatIDR(s.sales)
    )}</div></div>
    <div class="card"><div class="label">Est. COGS Resep</div><div class="val">${escapeHtml(
      formatIDR(s.cogs)
    )}</div></div>
    <div class="card"><div class="label">Margin Kotor (${escapeHtml(
      s.grossMarginPct
    )}%)</div><div class="val green">${escapeHtml(formatIDR(s.grossProfit))}</div></div>
    <div class="card"><div class="label">Saldo Kas Bersih</div><div class="val">${escapeHtml(
      formatIDR(s.cashBalance)
    )}</div></div>
    <div class="card"><div class="label">Kas Masuk Disetujui</div><div class="val green">${escapeHtml(
      formatIDR(s.cashIn)
    )}</div></div>
    <div class="card"><div class="label">Kas Keluar Disetujui</div><div class="val accent">${escapeHtml(
      formatIDR(s.cashOut)
    )}</div></div>
    <div class="card"><div class="label">Total Pembelian PO</div><div class="val">${escapeHtml(
      formatIDR(s.purchases)
    )}</div></div>
    <div class="card"><div class="label">Payroll Dibayar</div><div class="val">${escapeHtml(
      formatIDR(s.payrollPaid)
    )}</div></div>
  </div>

  <h2>Ringkasan Metode Pembayaran</h2>
  <table>
    <thead><tr><th>Metode</th><th class="r">Jumlah Order</th><th class="r">Total (Rp)</th></tr></thead>
    <tbody>${payRows}</tbody>
  </table>

  <h2>Produk Terlaris</h2>
  <table>
    <thead><tr><th>#</th><th>Nama Menu</th><th class="r">Qty</th><th class="r">Pendapatan (Rp)</th></tr></thead>
    <tbody>${topRows}</tbody>
  </table>

  <footer>
    <span>Dokumen internal ${escapeHtml(payload.storeName)} · Persediaan ≠ COGS</span>
    <span>Gunakan "Save as PDF" pada dialog cetak untuk menyimpan file PDF</span>
  </footer>
</body>
</html>`;

  return printHtmlInIframe(html);
}

export interface PrintablePurchaseOrder {
  poNumber: string;
  supplierName: string;
  status: string;
  totalAmount: number;
  note?: string;
  createdAt: number;
  requestedBy?: string;
  approvedBy?: string;
  items: Array<{ itemName: string; unit: string; qty: number; unitPrice: number; subtotal: number }>;
}

export function printPurchaseOrderSheet(po: PrintablePurchaseOrder, storeName: string): boolean {
  const rows = po.items
    .map(
      (it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(it.itemName)}</td>
        <td class="r">${escapeHtml(it.qty)} ${escapeHtml(it.unit)}</td>
        <td class="r">${escapeHtml(formatIDR(it.unitPrice))}</td>
        <td class="r">${escapeHtml(formatIDR(it.subtotal))}</td>
        <td class="c">☐</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>${escapeHtml(po.poNumber)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 12px; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #14261C; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { margin: 0; font-size: 18px; }
  .meta { color: #525252; font-size: 11px; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border-bottom: 1px solid #d4d4d4; padding: 8px 6px; text-align: left; }
  th { background: #f5f5f4; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .c { text-align: center; font-size: 15px; }
  .total { text-align: right; font-size: 15px; font-weight: 700; margin-top: 12px; }
  .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 48px; text-align: center; font-size: 11px; }
  .line { border-top: 1px solid #525252; margin-top: 48px; padding-top: 6px; }
</style></head>
<body>
  <header>
    <div>
      <h1>Purchase Order · ${escapeHtml(po.poNumber)}</h1>
      <div class="meta">${escapeHtml(storeName)} · Supplier: <b>${escapeHtml(po.supplierName)}</b> · Status: ${escapeHtml(po.status.toUpperCase())}</div>
    </div>
    <div class="meta" style="text-align:right">Tanggal: ${escapeHtml(formatKojiDateTime(po.createdAt))}<br/>Diajukan: ${escapeHtml(po.requestedBy || '-')}</div>
  </header>
  <table>
    <thead><tr><th>#</th><th>Nama Barang</th><th class="r">Qty Pesan</th><th class="r">Harga Satuan</th><th class="r">Subtotal</th><th class="c">Cek Terima</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total">Total PO: ${escapeHtml(formatIDR(po.totalAmount))}</div>
  ${po.note ? `<p class="meta"><b>Catatan:</b> ${escapeHtml(po.note)}</p>` : ''}
  <div class="sign">
    <div><div class="line">Diminta Oleh (${escapeHtml(po.requestedBy || 'Tim')})</div></div>
    <div><div class="line">Disetujui (${escapeHtml(po.approvedBy || 'Manager/Owner')})</div></div>
    <div><div class="line">Penerima &amp; Supplier</div></div>
  </div>
</body></html>`;
  return printHtmlInIframe(html);
}

export function printReorderListPdf(
  storeName: string,
  items: Array<{ name: string; supplier: string; currentStock: number; minStock: number; orderQty: number; unit: string; unitCost: number }>
): boolean {
  const rows = items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(i.name)}</td>
        <td>${escapeHtml(i.supplier || 'Umum')}</td>
        <td class="r">${escapeHtml(i.currentStock)} / ${escapeHtml(i.minStock)} ${escapeHtml(i.unit)}</td>
        <td class="r"><b>${escapeHtml(i.orderQty)} ${escapeHtml(i.unit)}</b></td>
        <td class="r">${escapeHtml(formatIDR(i.orderQty * i.unitCost))}</td>
      </tr>`
    )
    .join('');
  const grandTotal = items.reduce((s, i) => s + i.orderQty * i.unitCost, 0);
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>Daftar Reorder ${escapeHtml(storeName)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 12px; }
  h1 { margin: 0; font-size: 18px; }
  .meta { color: #525252; font-size: 11px; margin: 4px 0 14px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #d4d4d4; padding: 7px 6px; text-align: left; }
  th { background: #f5f5f4; font-size: 10px; text-transform: uppercase; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .total { text-align: right; font-size: 14px; font-weight: 700; margin-top: 12px; }
</style></head>
<body>
  <h1>Daftar Belanja / Reorder Stok Minimum</h1>
  <div class="meta">${escapeHtml(storeName)} · Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))} · ${items.length} item perlu restock</div>
  <table>
    <thead><tr><th>#</th><th>Bahan Baku</th><th>Supplier</th><th class="r">Stok / Min</th><th class="r">Saran Pesan</th><th class="r">Est. Biaya</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total">Estimasi Total Belanja: ${escapeHtml(formatIDR(grandTotal))}</div>
</body></html>`;
  return printHtmlInIframe(html);
}

export interface PrintablePayslip {
  periodKey: string;
  staffName: string;
  role: string;
  attendanceDays: number;
  lateCount: number;
  absentCount: number;
  disciplineScore: number;
  baseSalary: number;
  allowance: number;
  overtimeHours: number;
  overtimePay: number;
  deductionAmount: number;
  deductionReason?: string;
  netSalary: number;
  status: string;
  approvedBy?: string;
  bankName?: string;
  bankAccount?: string;
}

export function printPayslipPdf(slip: PrintablePayslip, storeName: string): boolean {
  const bankRow =
    slip.bankName || slip.bankAccount
      ? `<div><b>Rekening:</b> ${escapeHtml([slip.bankName, slip.bankAccount].filter(Boolean).join(' · '))}</div>`
      : '';
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>Slip Gaji ${escapeHtml(slip.staffName)} — ${escapeHtml(slip.periodKey)}</title>
<style>
  @page { size: A4 portrait; margin: 16mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 12px; line-height: 1.5; }
  .box { border: 1px solid #d4d4d4; border-radius: 10px; padding: 20px; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #14261C; padding-bottom: 10px; margin-bottom: 14px; }
  h1 { margin: 0; font-size: 18px; }
  .sub { font-size: 11px; color: #525252; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; background: #f7f6f2; padding: 10px 12px; border-radius: 8px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 7px 6px; border-bottom: 1px solid #e5e5e5; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .net { font-size: 16px; font-weight: 800; background: #14261C; color: #F7F6F2; }
  .note { margin-top: 12px; font-size: 10.5px; color: #525252; background: #fafaf9; border: 1px solid #e5e5e5; padding: 8px 10px; border-radius: 6px; }
  .sign { display: flex; justify-content: space-between; margin-top: 40px; font-size: 11px; }
  .line { width: 180px; border-top: 1px solid #525252; padding-top: 6px; text-align: center; }
</style></head>
<body>
  <div class="box">
    <header>
      <div>
        <h1>${escapeHtml(storeName)} — Slip Gaji</h1>
        <div class="sub">Periode: <b>${escapeHtml(slip.periodKey)}</b> · Status: ${escapeHtml(slip.status.toUpperCase())}</div>
      </div>
      <div class="sub" style="text-align:right">Dicetak: ${escapeHtml(new Date().toLocaleDateString('id-ID'))}</div>
    </header>
    <div class="grid">
      <div><b>Nama:</b> ${escapeHtml(slip.staffName)}</div>
      <div><b>Role:</b> ${escapeHtml(slip.role.toUpperCase())}</div>
      <div><b>Kehadiran:</b> ${escapeHtml(slip.attendanceDays)} hari (Telat: ${escapeHtml(slip.lateCount)} · Absen: ${escapeHtml(slip.absentCount)})</div>
      <div><b>Discipline Score:</b> ${escapeHtml(slip.disciplineScore)}/100 (Indikator evaluasi)</div>
      ${bankRow}
    </div>
    <table>
      <tr><td>Gaji Pokok</td><td class="r">${escapeHtml(formatIDR(slip.baseSalary))}</td></tr>
      <tr><td>Tunjangan</td><td class="r">${escapeHtml(formatIDR(slip.allowance))}</td></tr>
      <tr><td>Lembur (${escapeHtml(slip.overtimeHours)} jam)</td><td class="r">${escapeHtml(formatIDR(slip.overtimePay))}</td></tr>
      <tr><td>Potongan Sah ${slip.deductionReason ? `(${escapeHtml(slip.deductionReason)})` : ''}</td><td class="r">- ${escapeHtml(formatIDR(slip.deductionAmount))}</td></tr>
      <tr class="net"><td>GAJI BERSIH DITERIMA</td><td class="r">${escapeHtml(formatIDR(slip.netSalary))}</td></tr>
    </table>
    <div class="note">Catatan: Discipline Score bersifat informasional untuk evaluasi dan pembinaan tim — tidak memotong gaji secara otomatis tanpa persetujuan sah manajemen.</div>
    <div class="sign">
      <div class="line">Manajemen (${escapeHtml(slip.approvedBy || 'Owner/Manager')})</div>
      <div class="line">Penerima (${escapeHtml(slip.staffName)})</div>
    </div>
  </div>
</body></html>`;
  return printHtmlInIframe(html);
}

export function printPayrollBatchPdf(
  slips: PrintablePayslip[],
  periodKey: string,
  storeName: string,
  includeIndividualSlips = true
): boolean {
  if (slips.length === 0) return false;
  const totalBase = slips.reduce((s, x) => s + x.baseSalary, 0);
  const totalAllowance = slips.reduce((s, x) => s + x.allowance, 0);
  const totalOt = slips.reduce((s, x) => s + x.overtimePay, 0);
  const totalDed = slips.reduce((s, x) => s + x.deductionAmount, 0);
  const totalNet = slips.reduce((s, x) => s + x.netSalary, 0);

  const summaryRows = slips
    .map(
      (s, i) => `<tr>
        <td>${i + 1}</td>
        <td><b>${escapeHtml(s.staffName)}</b><div class="muted-sm">${escapeHtml(s.role.toUpperCase())}${s.bankName || s.bankAccount ? ` · ${escapeHtml([s.bankName, s.bankAccount].filter(Boolean).join(' '))}` : ''}</div></td>
        <td class="c">${escapeHtml(s.attendanceDays)}h / ${escapeHtml(s.lateCount)}t / ${escapeHtml(s.absentCount)}a</td>
        <td class="r">${escapeHtml(formatIDR(s.baseSalary))}</td>
        <td class="r">${escapeHtml(formatIDR(s.allowance))}</td>
        <td class="r">${escapeHtml(formatIDR(s.overtimePay))}</td>
        <td class="r">${s.deductionAmount > 0 ? '-' + escapeHtml(formatIDR(s.deductionAmount)) : '—'}</td>
        <td class="r"><b>${escapeHtml(formatIDR(s.netSalary))}</b></td>
        <td class="c">${escapeHtml(s.status.toUpperCase())}</td>
      </tr>`
    )
    .join('');

  const individualPages = includeIndividualSlips
    ? slips
        .map(
          (s) => `<div class="page-break slip-card">
            <header>
              <div>
                <h2>${escapeHtml(storeName)} — Slip Gaji</h2>
                <div class="sub">Periode: <b>${escapeHtml(s.periodKey)}</b> · Status: ${escapeHtml(s.status.toUpperCase())}</div>
              </div>
              <div class="sub" style="text-align:right">${escapeHtml(s.staffName)} (${escapeHtml(s.role.toUpperCase())})</div>
            </header>
            <div class="grid">
              <div><b>Kehadiran:</b> ${escapeHtml(s.attendanceDays)} hari (Telat: ${escapeHtml(s.lateCount)} · Absen: ${escapeHtml(s.absentCount)})</div>
              <div><b>Discipline Score:</b> ${escapeHtml(s.disciplineScore)}/100 (Indikator evaluasi)</div>
              ${s.bankName || s.bankAccount ? `<div style="grid-column:1 / -1"><b>Rekening:</b> ${escapeHtml([s.bankName, s.bankAccount].filter(Boolean).join(' · '))}</div>` : ''}
            </div>
            <table>
              <tr><td>Gaji Pokok</td><td class="r">${escapeHtml(formatIDR(s.baseSalary))}</td></tr>
              <tr><td>Tunjangan</td><td class="r">${escapeHtml(formatIDR(s.allowance))}</td></tr>
              <tr><td>Lembur (${escapeHtml(s.overtimeHours)} jam)</td><td class="r">${escapeHtml(formatIDR(s.overtimePay))}</td></tr>
              <tr><td>Potongan Sah ${s.deductionReason ? `(${escapeHtml(s.deductionReason)})` : ''}</td><td class="r">- ${escapeHtml(formatIDR(s.deductionAmount))}</td></tr>
              <tr class="net"><td>GAJI BERSIH DITERIMA</td><td class="r">${escapeHtml(formatIDR(s.netSalary))}</td></tr>
            </table>
            <div class="sign">
              <div class="line">Manajemen (${escapeHtml(s.approvedBy || 'Owner/Manager')})</div>
              <div class="line">Penerima (${escapeHtml(s.staffName)})</div>
            </div>
          </div>`
        )
        .join('')
    : '';

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>Rekap Payroll ${escapeHtml(storeName)} — ${escapeHtml(periodKey)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 11px; line-height: 1.4; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #14261C; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { margin: 0; font-size: 18px; }
  h2 { margin: 0; font-size: 16px; }
  .sub { font-size: 10.5px; color: #525252; }
  .muted-sm { font-size: 9.5px; color: #666; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border-bottom: 1px solid #d4d4d4; padding: 6px 5px; text-align: left; vertical-align: top; }
  th { background: #f5f5f4; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #525252; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .c { text-align: center; white-space: nowrap; }
  .tfoot td { background: #14261C; color: #F7F6F2; font-weight: 700; border: 0; }
  .sign { display: flex; justify-content: space-between; margin-top: 32px; font-size: 10.5px; }
  .line { width: 190px; border-top: 1px solid #525252; padding-top: 5px; text-align: center; }
  .page-break { page-break-before: always; break-before: page; }
  .slip-card { border: 1px solid #d4d4d4; border-radius: 10px; padding: 18px; max-width: 720px; margin: 0 auto; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 12px; background: #f7f6f2; padding: 8px 10px; border-radius: 6px; font-size: 11px; }
  .net td { font-size: 13px; font-weight: 800; background: #14261C; color: #F7F6F2; }
  .note { margin-top: 10px; font-size: 9.5px; color: #525252; }
</style></head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(storeName)} — Rekapitulasi Payroll</h1>
      <div class="sub">Periode: <b>${escapeHtml(periodKey)}</b> · ${slips.length} karyawan · Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}</div>
    </div>
    <div class="sub" style="text-align:right">Total Take Home Pay<br/><b style="font-size:15px;color:#14261C">${escapeHtml(formatIDR(totalNet))}</b></div>
  </header>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Karyawan / Rekening</th><th class="c">Hadir / Telat / Absen</th>
        <th class="r">Gaji Pokok</th><th class="r">Tunjangan</th><th class="r">Lembur</th><th class="r">Potongan</th><th class="r">Gaji Bersih</th><th class="c">Status</th>
      </tr>
    </thead>
    <tbody>
      ${summaryRows}
      <tr class="tfoot">
        <td colspan="3">TOTAL (${slips.length} slip)</td>
        <td class="r">${escapeHtml(formatIDR(totalBase))}</td>
        <td class="r">${escapeHtml(formatIDR(totalAllowance))}</td>
        <td class="r">${escapeHtml(formatIDR(totalOt))}</td>
        <td class="r">-${escapeHtml(formatIDR(totalDed))}</td>
        <td class="r">${escapeHtml(formatIDR(totalNet))}</td>
        <td></td>
      </tr>
    </tbody>
  </table>
  <div class="note">Catatan: Discipline Score bersifat informasional untuk evaluasi dan tidak memotong gaji secara otomatis. Gunakan "Save as PDF" pada dialog cetak untuk menyimpan dokumen PDF.</div>
  <div class="sign">
    <div class="line">Disiapkan Oleh (Admin / HR)</div>
    <div class="line">Disetujui Oleh (Owner / Manager)</div>
  </div>
  ${individualPages}
</body></html>`;
  return printHtmlInIframe(html);
}

export interface PrintableRosterRow {
  staffName: string;
  role: string;
  cells: Array<{ label: string; time: string }>;
}

export function printShiftRosterPdf(
  storeName: string,
  weekLabel: string,
  dayHeaders: Array<{ dateKey: string; label: string }>,
  rows: PrintableRosterRow[]
): boolean {
  const ths = dayHeaders
    .map((d) => `<th class="c">${escapeHtml(d.label)}<div class="muted-sm">${escapeHtml(d.dateKey.slice(5))}</div></th>`)
    .join('');
  const trs = rows
    .map(
      (r) => `<tr>
        <td><b>${escapeHtml(r.staffName)}</b><div class="muted-sm">${escapeHtml(r.role.toUpperCase())}</div></td>
        ${r.cells
          .map(
            (c) =>
              `<td class="c">${c.label ? `<b>${escapeHtml(c.label)}</b><div class="muted-sm">${escapeHtml(c.time)}</div>` : '<span class="muted-sm">—</span>'}</td>`
          )
          .join('')}
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>Jadwal Shift ${escapeHtml(storeName)} — ${escapeHtml(weekLabel)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 11px; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #14261C; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { margin: 0; font-size: 18px; }
  .sub { font-size: 10.5px; color: #525252; }
  .muted-sm { font-size: 9px; color: #666; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d4d4d4; padding: 7px 6px; text-align: left; }
  th { background: #14261C; color: #F7F6F2; font-size: 10px; }
  th .muted-sm { color: #d6d3d1; }
  .c { text-align: center; }
</style></head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(storeName)} — Jadwal Shift Mingguan</h1>
      <div class="sub">Periode: <b>${escapeHtml(weekLabel)}</b></div>
    </div>
    <div class="sub">Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}</div>
  </header>
  <table>
    <thead><tr><th>Karyawan</th>${ths}</tr></thead>
    <tbody>${trs || '<tr><td colspan="8" class="c">Belum ada jadwal shift pada minggu ini.</td></tr>'}</tbody>
  </table>
</body></html>`;
  return printHtmlInIframe(html);
}

export interface PrintableWarningLetter {
  letterNumber: string;
  level: 'SP1' | 'SP2' | 'SP3';
  staffName: string;
  staffRole: string;
  issuedDate: string;
  validUntil: string;
  subject: string;
  body: string;
  reason?: string;
  consequenceNote?: string;
  issuedBy?: string;
}

export function printWarningLetterPdf(
  letter: PrintableWarningLetter,
  storeName: string,
  storeAddress?: string
): boolean {
  const levelColor =
    letter.level === 'SP3' ? '#991b1b' : letter.level === 'SP2' ? '#b45309' : '#14261C';
  const paragraphs = String(letter.body || '')
    .split('\n')
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<div class="spacer"></div>'))
    .join('');

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8" /><title>${escapeHtml(letter.letterNumber)} — ${escapeHtml(letter.staffName)}</title>
<style>
  @page { size: A4 portrait; margin: 18mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #14261C; margin: 0; font-size: 12.5px; line-height: 1.65; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #14261C; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 20px; letter-spacing: 0.02em; }
  .addr { font-size: 11px; color: #525252; margin-top: 2px; }
  .badge { background: ${levelColor}; color: #fff; font-weight: 800; font-size: 14px; padding: 6px 14px; border-radius: 6px; letter-spacing: 0.06em; }
  .meta { background: #f7f6f2; border: 1px solid #d4d4d4; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; font-size: 12px; }
  .meta-row { display: flex; margin: 2px 0; }
  .meta-lbl { width: 150px; color: #525252; }
  .subject { font-weight: 800; font-size: 14px; margin: 14px 0 10px; text-transform: uppercase; letter-spacing: 0.02em; }
  p { margin: 0 0 8px; text-align: justify; }
  .spacer { height: 6px; }
  .note { margin-top: 14px; padding: 10px 12px; background: #fef3c7; border: 1px solid #f59e0b; border-radius: 6px; font-size: 11.5px; }
  .sign { display: flex; justify-content: space-between; margin-top: 48px; text-align: center; font-size: 11.5px; }
  .sign-col { width: 210px; }
  .line { border-top: 1px solid #525252; margin-top: 58px; padding-top: 6px; font-weight: 700; }
  footer { margin-top: 32px; border-top: 1px dashed #a3a3a3; padding-top: 8px; font-size: 10px; color: #737373; }
</style></head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(storeName)}</h1>
      ${storeAddress ? `<div class="addr">${escapeHtml(storeAddress)}</div>` : ''}
      <div class="addr">Dokumen Resmi HR &amp; Pembinaan Tim</div>
    </div>
    <div class="badge">${escapeHtml(letter.level)}</div>
  </header>

  <div class="meta">
    <div class="meta-row"><div class="meta-lbl">Nomor Surat</div><div><b>${escapeHtml(letter.letterNumber)}</b></div></div>
    <div class="meta-row"><div class="meta-lbl">Tanggal Terbit</div><div>${escapeHtml(letter.issuedDate)}</div></div>
    <div class="meta-row"><div class="meta-lbl">Masa Berlaku</div><div>${escapeHtml(letter.issuedDate)} s/d <b>${escapeHtml(letter.validUntil)}</b></div></div>
    <div class="meta-row"><div class="meta-lbl">Diberikan Kepada</div><div><b>${escapeHtml(letter.staffName)}</b> (${escapeHtml(letter.staffRole.toUpperCase())})</div></div>
    ${letter.reason ? `<div class="meta-row"><div class="meta-lbl">Perihal Pelanggaran</div><div>${escapeHtml(letter.reason)}</div></div>` : ''}
  </div>

  <div class="subject">${escapeHtml(letter.subject)}</div>
  <div>${paragraphs}</div>
  ${letter.consequenceNote ? `<div class="note"><b>Catatan / Tindak Lanjut:</b> ${escapeHtml(letter.consequenceNote)}</div>` : ''}

  <div class="sign">
    <div class="sign-col">
      <div>Mengetahui &amp; Menerbitkan,</div>
      <div class="line">${escapeHtml(letter.issuedBy || 'Owner / Store Manager')}</div>
      <div class="addr">Manajemen ${escapeHtml(storeName)}</div>
    </div>
    <div class="sign-col">
      <div>Diterima &amp; Dipahami Oleh,</div>
      <div class="line">${escapeHtml(letter.staffName)}</div>
      <div class="addr">${escapeHtml(letter.staffRole.toUpperCase())}</div>
    </div>
  </div>

  <footer>Dicetak pada ${escapeHtml(new Date().toLocaleString('id-ID'))} · Dokumen internal rahasia HR ${escapeHtml(storeName)}.</footer>
</body></html>`;
  return printHtmlInIframe(html);
}

