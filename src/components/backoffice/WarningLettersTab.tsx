import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileWarning,
  Pencil,
  Plus,
  Printer,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  erpApi,
  exportCsvSafely,
  type ErpEmployeeProfile,
  type ErpSpTemplate,
  type ErpWarningLetter,
} from '../../services/erpService';
import { printWarningLetterPdf } from '../../utils/thermalPrint';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysKey(base: string, days: number) {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function normalizeWaPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  return digits;
}

function renderTemplate(
  raw: string,
  vars: Record<string, string>
): string {
  return String(raw || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);
}

const LEVEL_BADGE: Record<ErpWarningLetter['level'], string> = {
  SP1: 'bg-amber-50 text-amber-800 border-amber-200',
  SP2: 'bg-orange-50 text-orange-800 border-orange-300',
  SP3: 'bg-red-50 text-red-800 border-red-300',
};

const STATUS_META: Record<ErpWarningLetter['status'], { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
  sent: { label: 'Terkirim', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  acknowledged: { label: 'Diterima', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  resolved: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

const PLACEHOLDERS = ['{{nama}}', '{{role}}', '{{nomor}}', '{{tanggal}}', '{{berlaku}}', '{{alasan}}', '{{toko}}'];

export function WarningLettersTab({
  letters,
  templates,
  profiles,
  staffOptions,
  storeName = 'Koji Space',
  storeAddress = '',
  whatsappConfigured = false,
  isManagerOrOwner,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  letters: ErpWarningLetter[];
  templates: ErpSpTemplate[];
  profiles: ErpEmployeeProfile[];
  staffOptions: Array<{ id: string; name: string; role: string }>;
  storeName?: string;
  storeAddress?: string;
  whatsappConfigured?: boolean;
  isManagerOrOwner: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'list' | 'templates'>('list');
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | 'SP1' | 'SP2' | 'SP3'>('all');
  const [busy, setBusy] = useState(false);

  // SP form modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingLetter, setEditingLetter] = useState<ErpWarningLetter | null>(null);
  const [level, setLevel] = useState<'SP1' | 'SP2' | 'SP3'>('SP1');
  const [letterNumber, setLetterNumber] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('barista');
  const [staffPhone, setStaffPhone] = useState('');
  const [issuedDate, setIssuedDate] = useState(todayKey());
  const [validUntil, setValidUntil] = useState(addDaysKey(todayKey(), 60));
  const [reason, setReason] = useState('');
  const [subject, setSubject] = useState('Surat Peringatan Pertama (SP1) — Pembinaan Disiplin Kerja');
  const [body, setBody] = useState('');
  const [consequenceNote, setConsequenceNote] = useState('');
  const [status, setStatus] = useState<ErpWarningLetter['status']>('draft');

  // Detail & send WA modal
  const [detailLetter, setDetailLetter] = useState<ErpWarningLetter | null>(null);
  const [sendPhoneOverride, setSendPhoneOverride] = useState('');

  // Template CRUD state
  const [editingTpl, setEditingTpl] = useState<ErpSpTemplate | null>(null);
  const [tplLevel, setTplLevel] = useState<'SP1' | 'SP2' | 'SP3'>('SP1');
  const [tplTitle, setTplTitle] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplValidDays, setTplValidDays] = useState('60');

  const profileByName = useMemo(() => {
    const map = new Map<string, ErpEmployeeProfile>();
    for (const p of profiles) map.set(p.name.trim().toLowerCase(), p);
    return map;
  }, [profiles]);

  const peopleList = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string; phone: string }>();
    for (const p of profiles) {
      map.set(p.name.trim().toLowerCase(), { id: p.staffId, name: p.name, role: p.role, phone: p.phone || '' });
    }
    for (const s of staffOptions) {
      const k = s.name.trim().toLowerCase();
      if (!map.has(k)) map.set(k, { id: s.id, name: s.name, role: s.role, phone: '' });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [profiles, staffOptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return letters.filter((w) => {
      if (levelFilter !== 'all' && w.level !== levelFilter) return false;
      if (q && !w.staffName.toLowerCase().includes(q) && !w.letterNumber.toLowerCase().includes(q) && !w.reason.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [letters, levelFilter, search]);

  const stats = useMemo(
    () => ({
      total: letters.length,
      sp1: letters.filter((w) => w.level === 'SP1').length,
      sp2: letters.filter((w) => w.level === 'SP2').length,
      sp3: letters.filter((w) => w.level === 'SP3').length,
      sent: letters.filter((w) => w.status === 'sent' || w.status === 'acknowledged').length,
    }),
    [letters]
  );

  const buildWaMessage = (w: ErpWarningLetter) =>
    `*${w.subject}*\nNo: ${w.letterNumber}\nKepada: ${w.staffName} (${w.staffRole.toUpperCase()})\nBerlaku: ${w.issuedDate} s/d ${w.validUntil}\n\n${w.body}${w.consequenceNote ? `\n\nCatatan: ${w.consequenceNote}` : ''}`;

  const applyTemplateToForm = (tpl: ErpSpTemplate, override?: { name?: string; role?: string; reason?: string; date?: string; num?: string }) => {
    const iDate = override?.date ?? issuedDate;
    const vUntil = addDaysKey(iDate, tpl.validDays || 60);
    const nextNum = override?.num ?? (letterNumber || `${tpl.level}/KOJI/${iDate.slice(0, 7).replace('-', '/')}/XXX`);
    setLevel(tpl.level);
    setValidUntil(vUntil);
    setSubject(tpl.subject);
    setBody(
      renderTemplate(tpl.body, {
        nama: override?.name ?? (staffName || '[Nama Karyawan]'),
        role: (override?.role ?? staffRole).toUpperCase(),
        nomor: nextNum,
        tanggal: iDate,
        berlaku: vUntil,
        alasan: override?.reason ?? (reason || '[Tuliskan pelanggaran / kronologi]'),
        toko: storeName,
      })
    );
  };

  const openCreateForm = () => {
    setEditingLetter(null);
    const today = todayKey();
    const firstPerson = peopleList[0];
    setIssuedDate(today);
    setLetterNumber('');
    setStaffName(firstPerson?.name || '');
    setStaffRole(firstPerson?.role || 'barista');
    setStaffPhone(firstPerson?.phone || '');
    setReason('');
    setConsequenceNote('');
    setStatus('draft');
    const defaultTpl = templates.find((t) => t.level === 'SP1') || templates[0];
    if (defaultTpl) {
      applyTemplateToForm(defaultTpl, { name: firstPerson?.name || '[Nama Karyawan]', role: firstPerson?.role || 'barista', reason: '[Tuliskan pelanggaran / kronologi]', date: today, num: '' });
    } else {
      setLevel('SP1');
      setValidUntil(addDaysKey(today, 60));
      setSubject('Surat Peringatan Pertama (SP1)');
      setBody('');
    }
    setFormOpen(true);
  };

  const openEditForm = (w: ErpWarningLetter) => {
    setEditingLetter(w);
    setLevel(w.level);
    setLetterNumber(w.letterNumber);
    setStaffName(w.staffName);
    setStaffRole(w.staffRole);
    setStaffPhone(w.staffPhone);
    setIssuedDate(w.issuedDate);
    setValidUntil(w.validUntil);
    setReason(w.reason);
    setSubject(w.subject);
    setBody(w.body);
    setConsequenceNote(w.consequenceNote || '');
    setStatus(w.status);
    setFormOpen(true);
  };

  const handleSaveLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !body.trim() || busy) return;
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      const matched = profileByName.get(staffName.trim().toLowerCase());
      const payload = {
        letterNumber: letterNumber.trim(),
        level,
        staffId: matched?.staffId,
        staffName: staffName.trim(),
        staffRole,
        staffPhone: staffPhone.trim(),
        issuedDate,
        validUntil,
        reason: reason.trim(),
        subject: subject.trim(),
        body: body.trim(),
        consequenceNote: consequenceNote.trim(),
        status,
      };
      if (editingLetter) {
        await erpApi.updateWarningLetter(editingLetter.id, payload, bearer);
        onToast(`Surat Peringatan ${editingLetter.letterNumber} diperbarui.`);
      } else {
        await erpApi.createWarningLetter(payload, bearer);
        onToast(`Surat Peringatan ${level} untuk ${staffName.trim()} berhasil dibuat.`);
      }
      setFormOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Surat Peringatan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLetter = async (w: ErpWarningLetter) => {
    if (!isManagerOrOwner || busy) return;
    setBusy(true);
    try {
      await erpApi.deleteWarningLetter(w.id, await resolveBearer());
      if (detailLetter?.id === w.id) setDetailLetter(null);
      onToast(`SP ${w.letterNumber} dihapus.`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus SP.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendWa = async (w: ErpWarningLetter, phone?: string) => {
    if (!isManagerOrOwner || busy) return;
    setBusy(true);
    try {
      const res = await erpApi.sendWarningLetterWa(w.id, phone, await resolveBearer());
      onToast(res.detail || `SP ${w.letterNumber} berhasil dikirim via WhatsApp.`);
      setDetailLetter(res.letter);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim SP via WhatsApp API.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyWa = async (w: ErpWarningLetter) => {
    try {
      await navigator.clipboard.writeText(buildWaMessage(w));
      onToast('Pesan SP berhasil disalin. Siap ditempel ke WhatsApp!');
    } catch {
      onToast('Gagal menyalin otomatis. Buka detail lalu blok teks pesan.');
    }
  };

  const handleMarkSent = async (w: ErpWarningLetter) => {
    try {
      const res = await erpApi.markWarningLetterSent(w.id, await resolveBearer());
      setDetailLetter(res.letter);
      onToast(`SP ${w.letterNumber} ditandai sudah terkirim.`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim() || busy) return;
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      const payload = {
        level: tplLevel,
        title: tplTitle.trim(),
        subject: tplSubject.trim(),
        body: tplBody.trim(),
        validDays: Number(tplValidDays || 60),
      };
      if (editingTpl) {
        await erpApi.updateSpTemplate(editingTpl.id, payload, bearer);
        onToast('Template SP diperbarui.');
      } else {
        await erpApi.createSpTemplate(payload, bearer);
        onToast('Template SP baru ditambahkan.');
      }
      setEditingTpl(null);
      setTplTitle('');
      setTplSubject('');
      setTplBody('');
      setTplValidDays('60');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan template SP.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async (t: ErpSpTemplate) => {
    if (busy) return;
    setBusy(true);
    try {
      await erpApi.deleteSpTemplate(t.id, await resolveBearer());
      if (editingTpl?.id === t.id) setEditingTpl(null);
      onToast(`Template "${t.title}" dihapus.`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus template.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Total SP</div>
          <div className="font-mono font-bold text-lg text-[#14261C]">{stats.total}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">SP1</div>
          <div className="font-mono font-bold text-lg text-amber-700">{stats.sp1}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">SP2</div>
          <div className="font-mono font-bold text-lg text-orange-700">{stats.sp2}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">SP3</div>
          <div className="font-mono font-bold text-lg text-red-700">{stats.sp3}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Terkirim WA</div>
          <div className="font-mono font-bold text-lg text-emerald-700">{stats.sent}</div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-neutral-200 p-1 bg-white">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${subTab === 'list' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600'}`}
          >
            Daftar Surat Peringatan ({letters.length})
          </button>
          {isManagerOrOwner && (
            <button
              type="button"
              onClick={() => setSubTab('templates')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${subTab === 'templates' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600'}`}
            >
              Kelola Template SP ({templates.length})
            </button>
          )}
        </div>

        {isManagerOrOwner && subTab === 'list' && (
          <div className="flex items-center gap-2">
            <span className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium ${whatsappConfigured ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
              {whatsappConfigured ? 'WA Gateway Siap' : 'WA API Belum Diatur (Mode Manual / Salin)'}
            </span>
            <button
              type="button"
              onClick={openCreateForm}
              className="px-3.5 py-2 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Buat SP Baru
            </button>
          </div>
        )}
      </div>

      {subTab === 'list' ? (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, nomor surat, alasan..."
                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs w-56"
              />
              {(['all', 'SP1', 'SP2', 'SP3'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevelFilter(lv)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${levelFilter === lv ? 'bg-[#14261C] text-[#F7F6F2]' : 'bg-neutral-100 text-neutral-600'}`}
                >
                  {lv === 'all' ? 'Semua' : lv}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                exportCsvSafely(
                  `surat-peringatan-${todayKey()}.csv`,
                  ['No Surat', 'Level', 'Karyawan', 'Role', 'No WA', 'Terbit', 'Berlaku s/d', 'Status', 'Alasan'],
                  filtered.map((w) => [w.letterNumber, w.level, w.staffName, w.staffRole, w.staffPhone, w.issuedDate, w.validUntil, w.status, w.reason])
                )
              }
              className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500 space-y-2">
              <FileWarning className="w-8 h-8 text-neutral-300 mx-auto" />
              <div>Belum ada Surat Peringatan (SP) yang tercatat.</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Nomor / Level</th>
                    <th className="text-left px-4 py-2.5">Karyawan &amp; WA</th>
                    <th className="text-left px-4 py-2.5">Perihal</th>
                    <th className="text-left px-3 py-2.5">Berlaku</th>
                    <th className="text-center px-3 py-2.5">Status</th>
                    <th className="text-right px-4 py-2.5">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {filtered.map((w) => {
                    const sm = STATUS_META[w.status] || STATUS_META.draft;
                    return (
                      <tr key={w.id} className="hover:bg-neutral-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${LEVEL_BADGE[w.level]}`}>
                            {w.level}
                          </span>
                          <div className="font-mono text-[11px] text-neutral-600 mt-1">{w.letterNumber}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#14261C]">{w.staffName}</div>
                          <div className="text-[11px] text-neutral-500 font-mono">{w.staffRole.toUpperCase()}{w.staffPhone ? ` · +${w.staffPhone}` : ' · Belum ada WA'}</div>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <div className="font-semibold text-[#14261C] truncate">{w.subject}</div>
                          <div className="text-[11px] text-neutral-500 truncate">{w.reason || '—'}</div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] whitespace-nowrap">
                          {w.issuedDate}
                          <div className="text-neutral-400">s/d {w.validUntil}</div>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${sm.cls}`}>
                            {sm.label}
                          </span>
                          {w.sentVia && (
                            <div className="text-[10px] text-neutral-400 mt-0.5">
                              {w.sentVia === 'wa_api' ? 'via WA API' : 'Manual WA'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailLetter(w);
                              setSendPhoneOverride(w.staffPhone || '');
                            }}
                            className="px-2.5 py-1 rounded bg-[#EA580C] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" /> Kirim WA
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ok = printWarningLetterPdf(w, storeName, storeAddress);
                              onToast(ok ? `PDF ${w.letterNumber} siap dicetak / disimpan.` : 'Gagal membuka pratinjau cetak.');
                            }}
                            className="px-2 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Cetak PDF resmi SP"
                          >
                            <Printer className="w-3 h-3" /> PDF
                          </button>
                          {isManagerOrOwner && (
                            <>
                              <button type="button" onClick={() => openEditForm(w)} className="p-1.5 rounded border border-neutral-300 hover:bg-neutral-100 cursor-pointer" title="Edit SP">
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button type="button" onClick={() => void handleDeleteLetter(w)} className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer" title="Hapus SP">
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSaveTemplate} className="lg:col-span-5 bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#14261C]">
                {editingTpl ? `Edit Template: ${editingTpl.title}` : 'Tambah Template SP Baru'}
              </div>
              {editingTpl && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTpl(null);
                    setTplTitle('');
                    setTplSubject('');
                    setTplBody('');
                    setTplValidDays('60');
                  }}
                  className="text-xs text-neutral-500 underline cursor-pointer"
                >
                  Batal
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={tplLevel} onChange={(e) => setTplLevel(e.target.value as 'SP1' | 'SP2' | 'SP3')} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs">
                <option value="SP1">SP1</option>
                <option value="SP2">SP2</option>
                <option value="SP3">SP3</option>
              </select>
              <input type="number" min="1" max="365" value={tplValidDays} onChange={(e) => setTplValidDays(e.target.value)} placeholder="Masa berlaku (hari)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            </div>
            <input type="text" required value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} placeholder="Judul template (mis. SP1 Keterlambatan)" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="text" required value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} placeholder="Perihal surat" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <div>
              <div className="flex flex-wrap gap-1 mb-1.5">
                {PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setTplBody((prev) => `${prev}${prev ? ' ' : ''}${ph}`)}
                    className="px-2 py-0.5 rounded bg-[#F7F6F2] border border-neutral-200 text-[10px] font-mono hover:bg-neutral-200 cursor-pointer"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea required rows={7} value={tplBody} onChange={(e) => setTplBody(e.target.value)} placeholder="Tulis isi template SP..." className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs leading-relaxed" />
            </div>
            <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
              {editingTpl ? 'Simpan Perubahan Template' : 'Tambah Template SP'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {templates.map((t) => (
              <div key={t.id} className="bg-white border border-neutral-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${LEVEL_BADGE[t.level]}`}>
                      {t.level}
                    </span>
                    <span className="ml-2 font-bold text-sm text-[#14261C]">{t.title}</span>
                    <div className="text-[11px] text-neutral-500 mt-0.5">Perihal: {t.subject} · Berlaku {t.validDays} hari</div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTpl(t);
                        setTplLevel(t.level);
                        setTplTitle(t.title);
                        setTplSubject(t.subject);
                        setTplBody(t.body);
                        setTplValidDays(String(t.validDays));
                      }}
                      className="p-1.5 rounded border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
                      title="Edit template"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTemplate(t)}
                      className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      title="Hapus template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] text-neutral-600 bg-[#F7F6F2] rounded-xl p-3 font-sans leading-relaxed m-0 max-h-36 overflow-y-auto">
                  {t.body}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit SP Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-4" onClick={() => setFormOpen(false)}>
          <form onSubmit={handleSaveLetter} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="font-bold text-sm text-[#14261C]">
                {editingLetter ? `Edit Surat Peringatan (${editingLetter.letterNumber})` : 'Buat Surat Peringatan (SP) Baru'}
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {templates.length > 0 && (
              <div className="bg-[#F7F6F2] rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#14261C]">Pakai Template:</span>
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplateToForm(tpl)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${LEVEL_BADGE[tpl.level]}`}
                  >
                    {tpl.level} · {tpl.title.slice(0, 26)}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Level SP</label>
                <select value={level} onChange={(e) => setLevel(e.target.value as 'SP1' | 'SP2' | 'SP3')} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs">
                  <option value="SP1">SP1 — Peringatan Pertama</option>
                  <option value="SP2">SP2 — Peringatan Kedua</option>
                  <option value="SP3">SP3 — Peringatan Terakhir</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Nomor Surat (kosong = otomatis)</label>
                <input type="text" value={letterNumber} onChange={(e) => setLetterNumber(e.target.value)} placeholder="SP1/KOJI/2026/12/001" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value as ErpWarningLetter['status'])} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs">
                  <option value="draft">Draft</option>
                  <option value="sent">Terkirim</option>
                  <option value="acknowledged">Diterima Karyawan</option>
                  <option value="resolved">Selesai / Pembinaan Tutup</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Nama Karyawan *</label>
                <input
                  type="text"
                  required
                  list="sp-staff-list"
                  value={staffName}
                  onChange={(e) => {
                    setStaffName(e.target.value);
                    const matched = peopleList.find((p) => p.name.toLowerCase() === e.target.value.trim().toLowerCase());
                    if (matched) {
                      setStaffRole(matched.role);
                      if (matched.phone) setStaffPhone(matched.phone);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                />
                <datalist id="sp-staff-list">
                  {peopleList.map((p) => <option key={p.id} value={p.name} />)}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Jabatan / Role</label>
                <input type="text" value={staffRole} onChange={(e) => setStaffRole(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Nomor WA Karyawan</label>
                <input type="tel" value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} placeholder="0812xxxx / 62812xxxx" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Tanggal Terbit</label>
                <input type="date" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Berlaku Sampai</label>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">Perihal / Judul Surat</label>
              <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">Alasan Pelanggaran (Ringkas)</label>
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mis. Terlambat masuk 4x dalam 2 minggu tanpa keterangan" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">Isi Lengkap Surat Peringatan *</label>
              <textarea required rows={8} value={body} onChange={(e) => setBody(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs leading-relaxed" />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">Catatan Tindak Lanjut / Pembinaan (Opsional)</label>
              <input type="text" value={consequenceNote} onChange={(e) => setConsequenceNote(e.target.value)} placeholder="Mis. Sesi evaluasi bersama Store Manager hari Jumat pukul 14:00" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-neutral-300 text-xs font-semibold cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
                {editingLetter ? 'Simpan Perubahan' : 'Simpan Draft SP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail & Send WhatsApp Modal */}
      {detailLetter && (
        <div className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-4" onClick={() => setDetailLetter(null)}>
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${LEVEL_BADGE[detailLetter.level]}`}>{detailLetter.level}</span>
                  <span className="font-bold text-sm text-[#14261C]">{detailLetter.letterNumber}</span>
                </div>
                <div className="text-xs text-neutral-500 mt-0.5">
                  {detailLetter.staffName} ({detailLetter.staffRole.toUpperCase()}) · Berlaku {detailLetter.issuedDate} s/d {detailLetter.validUntil}
                </div>
              </div>
              <button type="button" onClick={() => setDetailLetter(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <pre className="whitespace-pre-wrap text-xs text-neutral-800 bg-[#F7F6F2] border border-neutral-200 rounded-xl p-4 font-sans leading-relaxed m-0 max-h-60 overflow-y-auto">
              {buildWaMessage(detailLetter)}
            </pre>

            {detailLetter.waLastDetail && (
              <div className="text-[11px] bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-neutral-600">
                Status kirim terakhir: <strong>{detailLetter.waLastDetail}</strong>
              </div>
            )}

            <div className="space-y-2.5">
              <label className="block text-[11px] font-semibold text-[#14261C]">Nomor WhatsApp Tujuan (mis. 0812xxxx atau nomor grup)</label>
              <input
                type="tel"
                value={sendPhoneOverride}
                onChange={(e) => setSendPhoneOverride(e.target.value)}
                placeholder="Kosongkan untuk pakai nomor default di Pengaturan Automation"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSendWa(detailLetter, sendPhoneOverride)}
                  className="py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim Otomatis via WA API
                </button>
                <a
                  href={`https://wa.me/${normalizeWaPhone(sendPhoneOverride || detailLetter.staffPhone)}?text=${encodeURIComponent(buildWaMessage(detailLetter))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Buka WhatsApp (wa.me)
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyWa(detailLetter)}
                  className="py-2 rounded-xl border border-neutral-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin Pesan WA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = printWarningLetterPdf(detailLetter, storeName, storeAddress);
                    onToast(ok ? `PDF ${detailLetter.letterNumber} siap dicetak / disimpan.` : 'Gagal membuka pratinjau cetak.');
                  }}
                  className="py-2 rounded-xl border border-neutral-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak / Simpan PDF SP
                </button>
              </div>
              {isManagerOrOwner && detailLetter.status === 'draft' && (
                <button
                  type="button"
                  onClick={() => void handleMarkSent(detailLetter)}
                  className="w-full py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Sudah Dikirim Manual
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
