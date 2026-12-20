import React, { useEffect, useState } from 'react';
import { Grid2x2, Printer, QrCode, X } from 'lucide-react';
import { QrTable, StoreConfig } from '../../data/kojiOpsData';
import { QrEntry } from '../../data/kojiGrowthData';
import { KojiLogoMark } from '../shared/KojiBrand';
import { QrCodeBox } from './QrCodeBox';

interface QrTablePrintModalProps {
  open: boolean;
  onClose: () => void;
  tables: QrTable[];
  qrEntries?: QrEntry[];
  initialTableId?: string | null;
  initialEntryId?: string | null;
  storeConfig: StoreConfig;
}

export function QrTablePrintModal({
  open,
  onClose,
  tables,
  qrEntries = [],
  initialTableId = null,
  initialEntryId = null,
  storeConfig,
}: QrTablePrintModalProps) {
  const activeTables = tables.filter((t) => t.active);
  const activeEntries = qrEntries.filter((e) => e.active);
  const [scope, setScope] = useState<'tables' | 'entries'>(
    initialEntryId ? 'entries' : 'tables'
  );
  const [mode, setMode] = useState<'single' | 'grid'>(
    initialTableId || initialEntryId ? 'single' : 'grid'
  );
  const [selectedId, setSelectedId] = useState<string>(
    initialTableId || activeTables[0]?.id || tables[0]?.id || ''
  );
  const [selectedEntryId, setSelectedEntryId] = useState<string>(
    initialEntryId || activeEntries[0]?.id || qrEntries[0]?.id || ''
  );

  useEffect(() => {
    if (initialEntryId) {
      setScope('entries');
      setMode('single');
      setSelectedEntryId(initialEntryId);
    } else if (initialTableId) {
      setScope('tables');
      setMode('single');
      setSelectedId(initialTableId);
    }
  }, [initialTableId, initialEntryId]);

  if (!open) return null;

  const chosenSingle =
    tables.find((t) => t.id === selectedId) || activeTables[0] || tables[0] || null;
  const chosenEntry =
    qrEntries.find((e) => e.id === selectedEntryId) || activeEntries[0] || qrEntries[0] || null;

  const tablesToPrint =
    mode === 'single'
      ? chosenSingle
        ? [chosenSingle]
        : []
      : activeTables.length > 0
      ? activeTables
      : tables;

  const entriesToPrint =
    mode === 'single'
      ? chosenEntry
        ? [chosenEntry]
        : []
      : activeEntries.length > 0
      ? activeEntries
      : qrEntries;

  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://kojispace.id/';

  const buildEntryScanUrl = (entry: QrEntry): string => {
    const params = new URLSearchParams();
    if (entry.qrType === 'table' && entry.tableCode) {
      params.set('meja', entry.tableCode);
    } else if (entry.qrType === 'wifi') {
      params.set('qr', 'wifi');
    } else if (entry.qrType === 'campaign') {
      params.set('qr', 'campaign');
      if (entry.campaignId) params.set('campaign', entry.campaignId);
    } else {
      params.set('qr', entry.slug || 'public');
    }
    if (entry.branchId) params.set('branch', entry.branchId);
    if (entry.source) params.set('source', entry.source);
    return `${origin}?${params.toString()}`;
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Controls Header (Hidden during print) */}
        <div className="no-print px-6 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3 bg-[#F7F6F2]">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#14261C] font-bold flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-[#EA580C]" />
              Preview Cetak QR Asli (Real Print Sheet)
            </div>
            <h3 className="koji-cond text-2xl m-0 leading-none mt-1 text-[#14261C]">
              KARTU MEJA, VENUE &amp; GUEST WI-FI KOJI SPACE
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {qrEntries.length > 0 && (
              <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('tables')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    scope === 'tables'
                      ? 'bg-[#14261C] text-[#F7F6F2]'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  QR Meja ({tables.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('entries')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    scope === 'entries'
                      ? 'bg-[#14261C] text-[#F7F6F2]'
                      : 'text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  QR Venue / Wi-Fi / Promo ({qrEntries.length})
                </button>
              </div>
            )}

            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  mode === 'single'
                    ? 'bg-[#14261C] text-[#F7F6F2]'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                1 Kartu (Tent A6)
              </button>
              <button
                type="button"
                onClick={() => setMode('grid')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer inline-flex items-center gap-1 ${
                  mode === 'grid'
                    ? 'bg-[#14261C] text-[#F7F6F2]'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" /> Semua Aktif (
                {scope === 'tables' ? tablesToPrint.length : entriesToPrint.length})
              </button>
            </div>

            {mode === 'single' && scope === 'tables' && (
              <select
                value={chosenSingle?.id || ''}
                onChange={(e) => setSelectedId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.tableCode}) {!t.active ? '[Nonaktif]' : ''}
                  </option>
                ))}
              </select>
            )}

            {mode === 'single' && scope === 'entries' && (
              <select
                value={chosenEntry?.id || ''}
                onChange={(e) => setSelectedEntryId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
              >
                {qrEntries.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.title} ({ent.qrType.toUpperCase()}) {!ent.active ? '[Nonaktif]' : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Cetak / Save PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 cursor-pointer"
              aria-label="Tutup preview cetak"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Real Printable Area */}
        <div className="flex-1 overflow-y-auto p-6 bg-neutral-200/75">
          <div id="koji-print-root" className="mx-auto">
            {scope === 'tables' ? (
              tablesToPrint.length === 0 ? (
                <div className="bg-white rounded-xl p-10 text-center text-sm text-neutral-500">
                  Belum ada meja QR untuk dicetak.
                </div>
              ) : (
                <div
                  className={
                    mode === 'single'
                      ? 'flex justify-center'
                      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
                  }
                >
                  {tablesToPrint.map((tbl) => {
                    const branchQuery = tbl.branchId
                      ? `&branch=${encodeURIComponent(tbl.branchId)}`
                      : '';
                    const scanUrl = `${origin}?meja=${encodeURIComponent(tbl.tableCode)}${branchQuery}&source=table_tent`;
                    return (
                      <div
                        key={tbl.id}
                        className={`koji-print-card bg-[#F7F6F2] text-[#14261C] border-2 border-[#14261C] rounded-3xl overflow-hidden shadow-lg flex flex-col justify-between ${
                          mode === 'single' ? 'w-full max-w-[360px]' : 'w-full'
                        }`}
                      >
                        <div className="bg-[#14261C] text-[#F7F6F2] px-5 py-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <KojiLogoMark
                              className="w-8 h-8"
                              colors={['#F7F6F2', '#EA580C', '#F7F6F2', '#FFB27A']}
                            />
                            <div>
                              <div className="koji-cond text-lg tracking-wider leading-none">
                                {storeConfig.storeName.toUpperCase()}
                              </div>
                              <div className="text-[11px] font-mono text-[#FFB27A] mt-0.5">
                                {tbl.area}
                              </div>
                            </div>
                          </div>
                          <div className="px-3 py-1 rounded-full bg-[#EA580C] text-white font-mono text-xs font-bold">
                            MEJA {tbl.tableCode}
                          </div>
                        </div>

                        <div className="px-6 py-5 flex flex-col items-center text-center space-y-3 bg-[#F7F6F2]">
                          <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#14261C] font-bold">
                            SCAN UNTUK PESAN &amp; WI-FI
                          </div>

                          <div className="p-3 bg-white rounded-2xl border-2 border-[#14261C]/20 shadow-xs">
                            <QrCodeBox
                              value={scanUrl}
                              size={mode === 'single' ? 210 : 168}
                              darkColor="#14261C"
                              lightColor="#ffffff"
                            />
                          </div>

                          <div>
                            <div className="koji-cond text-3xl text-[#14261C] leading-none">
                              {tbl.label.toUpperCase()}
                            </div>
                            <p className="text-[11px] text-[#14261C]/75 mt-1.5 m-0 leading-snug max-w-[240px]">
                              Pesan langsung sebagai Tamu atau Member My Koji. Bayar cepat via QRIS.
                            </p>
                          </div>
                        </div>

                        <div className="bg-white/85 border-t border-[#14261C]/15 px-5 py-2.5 flex items-center justify-between text-[11px] font-mono text-[#14261C]">
                          <span className="truncate max-w-[180px]">?meja={tbl.tableCode}</span>
                          <span className="font-bold text-[#EA580C]">QRIS · TABLE SERVICE</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : entriesToPrint.length === 0 ? (
              <div className="bg-white rounded-xl p-10 text-center text-sm text-neutral-500">
                Belum ada QR Venue / Wi-Fi / Campaign untuk dicetak.
              </div>
            ) : (
              <div
                className={
                  mode === 'single'
                    ? 'flex justify-center'
                    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
                }
              >
                {entriesToPrint.map((entry) => {
                  const scanUrl = buildEntryScanUrl(entry);
                  const badgeLabel =
                    entry.qrType === 'wifi'
                      ? 'GUEST WI-FI'
                      : entry.qrType === 'campaign'
                      ? 'CAMPAIGN QR'
                      : 'PUBLIC VENUE';
                  const ctaTitle =
                    entry.qrType === 'wifi'
                      ? 'SCAN UNTUK AKSES WI-FI TAMU'
                      : entry.qrType === 'campaign'
                      ? 'SCAN PROMO & BUNDLE SPESIAL'
                      : 'SCAN MENU, WI-FI & MY KOJI';
                  return (
                    <div
                      key={entry.id}
                      className={`koji-print-card bg-[#F7F6F2] text-[#14261C] border-2 border-[#14261C] rounded-3xl overflow-hidden shadow-lg flex flex-col justify-between ${
                        mode === 'single' ? 'w-full max-w-[360px]' : 'w-full'
                      }`}
                    >
                      <div className="bg-[#14261C] text-[#F7F6F2] px-5 py-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <KojiLogoMark
                            className="w-8 h-8"
                            colors={['#F7F6F2', '#EA580C', '#F7F6F2', '#FFB27A']}
                          />
                          <div>
                            <div className="koji-cond text-lg tracking-wider leading-none">
                              {storeConfig.storeName.toUpperCase()}
                            </div>
                            <div className="text-[11px] font-mono text-[#FFB27A] mt-0.5">
                              {entry.zone || entry.branchId}
                            </div>
                          </div>
                        </div>
                        <div className="px-3 py-1 rounded-full bg-[#EA580C] text-white font-mono text-[11px] font-bold">
                          {badgeLabel}
                        </div>
                      </div>

                      <div className="px-6 py-5 flex flex-col items-center text-center space-y-3 bg-[#F7F6F2]">
                        <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#14261C] font-bold">
                          {ctaTitle}
                        </div>

                        <div className="p-3 bg-white rounded-2xl border-2 border-[#14261C]/20 shadow-xs">
                          <QrCodeBox
                            value={scanUrl}
                            size={mode === 'single' ? 210 : 168}
                            darkColor="#14261C"
                            lightColor="#ffffff"
                          />
                        </div>

                        <div>
                          <div className="koji-cond text-3xl text-[#14261C] leading-none">
                            {entry.title.toUpperCase()}
                          </div>
                          <p className="text-[11px] text-[#14261C]/75 mt-1.5 m-0 leading-snug max-w-[240px]">
                            {entry.qrType === 'wifi'
                              ? 'Lihat SSID & kata sandi Wi-Fi langsung tanpa wajib daftar.'
                              : 'Akses sambutan meja, menu Koji, dan promo aktif.'}
                          </p>
                        </div>
                      </div>

                      <div className="bg-white/85 border-t border-[#14261C]/15 px-5 py-2.5 flex items-center justify-between text-[11px] font-mono text-[#14261C]">
                        <span className="truncate max-w-[180px]">?qr={entry.slug}</span>
                        <span className="font-bold text-[#EA580C]">{entry.source || 'KOJI'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
