import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  JobdeskSubmission,
  formatIDR,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import {
  erpApi,
  exportCsvSafely,
  type ErpEmployeeProfile,
  type ErpPayrollSlip,
  type ErpShiftSchedule,
} from '../../services/erpService';
import {
  printPayrollBatchPdf,
  printPayslipPdf,
  printShiftRosterPdf,
} from '../../utils/thermalPrint';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthKey() {
  return todayKey().slice(0, 7);
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getMondayOf(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateKey(d);
}

function addDays(dateKey: string, days: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

const DAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function parseMinutes(hhmm: string): number | null {
  const parts = String(hhmm || '').split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function createdAtMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof val === 'object' && 'toMillis' in (val as Record<string, unknown>)) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    const sec = Number((val as { seconds?: number }).seconds);
    if (Number.isFinite(sec)) return sec * 1000;
  }
  return null;
}

export interface ComputedPeriodMetrics {
  attendanceDays: number;
  lateCount: number;
  absentCount: number;
  estimatedOvertimeHours: number;
  disciplineScore: number;
  scheduledWorkDays: number;
  cleaningPhotos: number;
}

function computeStaffPeriodMetrics(
  staffName: string,
  periodKey: string,
  attendanceRecords: AttendanceRecord[],
  jobdeskSubmissions: JobdeskSubmission[],
  shifts: ErpShiftSchedule[]
): ComputedPeriodMetrics {
  const key = staffName.trim().toLowerCase();
  const today = todayKey();

  const staffAtt = attendanceRecords.filter(
    (r) => String(r.dateKey || '').startsWith(periodKey) && r.staffName.trim().toLowerCase() === key
  );
  const staffShifts = shifts.filter(
    (s) => s.dateKey.startsWith(periodKey) && s.staffName.trim().toLowerCase() === key && s.shiftType !== 'off'
  );
  const staffChecks = jobdeskSubmissions.filter(
    (c) => String(c.dateKey || '').startsWith(periodKey) && c.staffName.trim().toLowerCase() === key
  );

  const shiftByDate = new Map<string, ErpShiftSchedule>();
  for (const s of staffShifts) {
    if (!shiftByDate.has(s.dateKey)) shiftByDate.set(s.dateKey, s);
  }

  const clockInDates = new Set<string>();
  const firstInByDate = new Map<string, number>();
  const lastOutByDate = new Map<string, number>();
  let cleaningPhotos = 0;
  let redoCount = 0;

  for (const r of staffAtt) {
    const ts = createdAtMs(r.createdAt);
    cleaningPhotos += (r.cleaningPhotos || []).length;
    if (r.verificationStatus === 'redo') redoCount++;
    if (r.type === 'clock_in') {
      clockInDates.add(r.dateKey);
      if (ts !== null) {
        const prev = firstInByDate.get(r.dateKey);
        if (prev === undefined || ts < prev) firstInByDate.set(r.dateKey, ts);
      }
    } else if (r.type === 'clock_out' && ts !== null) {
      const prev = lastOutByDate.get(r.dateKey);
      if (prev === undefined || ts > prev) lastOutByDate.set(r.dateKey, ts);
    }
  }

  let lateCount = 0;
  let absentCount = 0;
  let overtimeMins = 0;

  for (const s of staffShifts) {
    const startMin = parseMinutes(s.startTime);
    const endMin = parseMinutes(s.endTime);
    const scheduledDur = startMin !== null && endMin !== null && endMin > startMin ? endMin - startMin : 480;

    if (!clockInDates.has(s.dateKey)) {
      if (s.dateKey < today) absentCount++;
      continue;
    }

    const inMs = firstInByDate.get(s.dateKey);
    if (inMs !== undefined && startMin !== null) {
      const d = new Date(inMs);
      const actualMin = d.getHours() * 60 + d.getMinutes();
      if (actualMin > startMin + 10) lateCount++;
    }

    const outMs = lastOutByDate.get(s.dateKey);
    if (inMs !== undefined && outMs !== undefined && outMs > inMs) {
      const workedMin = (outMs - inMs) / 60000;
      if (workedMin > scheduledDur + 30) {
        overtimeMins += workedMin - scheduledDur;
      }
    }
  }

  // Also count overtime on unscheduled days worked > 8h
  for (const [dKey, inMs] of firstInByDate.entries()) {
    if (shiftByDate.has(dKey)) continue;
    const outMs = lastOutByDate.get(dKey);
    if (outMs !== undefined && outMs > inMs) {
      const workedMin = (outMs - inMs) / 60000;
      if (workedMin > 510) overtimeMins += workedMin - 480;
    }
  }

  const avgCompletion = staffChecks.length
    ? staffChecks.reduce((s, c) => s + (c.completionRate || 0), 0) / staffChecks.length
    : 0;
  for (const c of staffChecks) {
    if (c.verificationStatus === 'redo') redoCount++;
  }

  const scheduledWorkDays = staffShifts.length;
  const attendanceDays = clockInDates.size;
  const attendanceRate = scheduledWorkDays > 0
    ? Math.min(100, Math.round((attendanceDays / scheduledWorkDays) * 100))
    : attendanceDays > 0 ? 100 : 0;
  const photoBonus = Math.min(20, cleaningPhotos * 4);
  const redoPenalty = redoCount * 5;
  const disciplineScore = Math.max(
    0,
    Math.min(100, Math.round(attendanceRate * 0.5 + avgCompletion * 0.3 + photoBonus - redoPenalty))
  );

  return {
    attendanceDays,
    lateCount,
    absentCount,
    estimatedOvertimeHours: Math.round((overtimeMins / 60) * 2) / 2,
    disciplineScore,
    scheduledWorkDays,
    cleaningPhotos,
  };
}

const SHIFT_META: Record<ErpShiftSchedule['shiftType'], { label: string; short: string; cls: string }> = {
  opening: { label: 'Opening', short: 'OPN', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  mid: { label: 'Mid-Shift', short: 'MID', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  closing: { label: 'Closing', short: 'CLS', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  off: { label: 'Libur / Off', short: 'OFF', cls: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
};

/* ======================== SHIFT SCHEDULE ======================== */
export function ShiftScheduleTab({
  shifts,
  staffOptions,
  isManagerOrOwner,
  storeName = 'Koji Space',
  resolveBearer,
  onRefresh,
  onToast,
}: {
  shifts: ErpShiftSchedule[];
  staffOptions: Array<{ id: string; name: string; role: string }>;
  isManagerOrOwner: boolean;
  storeName?: string;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [weekStart, setWeekStart] = useState(() => getMondayOf(todayKey()));
  const [dateFilter, setDateFilter] = useState('');
  const [staffName, setStaffName] = useState(staffOptions[0]?.name || '');
  const [role, setRole] = useState(staffOptions[0]?.role || 'barista');
  const [dateKey, setDateKey] = useState(todayKey());
  const [shiftType, setShiftType] = useState<ErpShiftSchedule['shiftType']>('opening');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');
  const [busy, setBusy] = useState(false);

  const [editingShift, setEditingShift] = useState<ErpShiftSchedule | null>(null);
  const [swapShift, setSwapShift] = useState<ErpShiftSchedule | null>(null);
  const [swapTarget, setSwapTarget] = useState('');
  const [swapReason, setSwapReason] = useState('');

  const weekDays = useMemo(
    () =>
      DAY_LABELS.map((label, idx) => {
        const dk = addDays(weekStart, idx);
        return { dateKey: dk, label };
      }),
    [weekStart]
  );

  const weekLabel = `${weekDays[0].dateKey} s/d ${weekDays[6].dateKey}`;

  const rosterPeople = useMemo(() => {
    const map = new Map<string, { name: string; role: string }>();
    for (const o of staffOptions) {
      map.set(o.name.trim().toLowerCase(), { name: o.name, role: o.role });
    }
    for (const s of shifts) {
      const k = s.staffName.trim().toLowerCase();
      if (!map.has(k)) map.set(k, { name: s.staffName, role: s.role });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [staffOptions, shifts]);

  const conflictShift = useMemo(() => {
    if (!staffName.trim() || shiftType === 'off') return null;
    return shifts.find(
      (s) =>
        s.id !== editingShift?.id &&
        s.dateKey === dateKey &&
        s.shiftType !== 'off' &&
        s.staffName.trim().toLowerCase() === staffName.trim().toLowerCase()
    );
  }, [shifts, staffName, dateKey, shiftType, editingShift]);

  const filtered = useMemo(
    () => shifts.filter((s) => (!dateFilter ? true : s.dateKey === dateFilter)),
    [shifts, dateFilter]
  );

  const pendingSwaps = useMemo(() => shifts.filter((s) => s.swapStatus === 'pending'), [shifts]);

  const applyShiftPreset = (v: ErpShiftSchedule['shiftType']) => {
    setShiftType(v);
    if (v === 'opening') { setStartTime('08:00'); setEndTime('16:00'); }
    else if (v === 'mid') { setStartTime('12:00'); setEndTime('20:00'); }
    else if (v === 'closing') { setStartTime('15:00'); setEndTime('23:00'); }
    else { setStartTime('00:00'); setEndTime('00:00'); }
  };

  const resetForm = () => {
    setEditingShift(null);
    setDateKey(todayKey());
    applyShiftPreset('opening');
  };

  const startEdit = (s: ErpShiftSchedule) => {
    setEditingShift(s);
    setStaffName(s.staffName);
    setRole(s.role);
    setDateKey(s.dateKey);
    setShiftType(s.shiftType);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || busy) return;
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      if (editingShift) {
        await erpApi.updateShift(
          editingShift.id,
          { staffName: staffName.trim(), role, dateKey, shiftType, startTime, endTime },
          bearer
        );
        onToast('Jadwal shift diperbarui.');
        setEditingShift(null);
      } else {
        const matched = staffOptions.find((o) => o.name === staffName.trim());
        await erpApi.createShift(
          { staffId: matched?.id, staffName: staffName.trim(), role, dateKey, shiftType, startTime, endTime },
          bearer
        );
        onToast('Jadwal shift berhasil disimpan.');
      }
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShift = async (id: string) => {
    if (!isManagerOrOwner || busy) return;
    setBusy(true);
    try {
      await erpApi.deleteShift(id, await resolveBearer());
      if (editingShift?.id === id) setEditingShift(null);
      onToast('Jadwal shift dihapus.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPrevWeek = async () => {
    if (!isManagerOrOwner || busy) return;
    const prevStart = addDays(weekStart, -7);
    const prevEnd = addDays(weekStart, -1);
    const prevShifts = shifts.filter((s) => s.dateKey >= prevStart && s.dateKey <= prevEnd);
    if (prevShifts.length === 0) {
      onToast('Tidak ada jadwal di minggu sebelumnya untuk disalin.');
      return;
    }
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      let copied = 0;
      for (const s of prevShifts) {
        const targetDate = addDays(s.dateKey, 7);
        const alreadyExists = shifts.some(
          (x) =>
            x.dateKey === targetDate &&
            x.staffName.trim().toLowerCase() === s.staffName.trim().toLowerCase()
        );
        if (alreadyExists) continue;
        await erpApi.createShift(
          {
            staffId: s.staffId,
            staffName: s.staffName,
            role: s.role,
            dateKey: targetDate,
            shiftType: s.shiftType,
            startTime: s.startTime,
            endTime: s.endTime,
          },
          bearer
        );
        copied++;
      }
      onToast(
        copied > 0
          ? `${copied} jadwal berhasil disalin dari minggu sebelumnya.`
          : 'Semua jadwal minggu ini sudah terisi.'
      );
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyalin jadwal.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapShift || !swapTarget.trim()) return;
    try {
      await erpApi.requestShiftSwap(swapShift.id, swapTarget.trim(), swapReason.trim(), await resolveBearer());
      setSwapShift(null);
      setSwapTarget('');
      setSwapReason('');
      onToast('Permintaan tukar shift dikirim untuk persetujuan Manager.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengajukan tukar shift.');
    }
  };

  const handleReviewSwap = async (id: string, decision: 'approve' | 'reject') => {
    try {
      await erpApi.reviewShiftSwap(id, decision, await resolveBearer());
      onToast(decision === 'approve' ? 'Tukar shift disetujui.' : 'Tukar shift ditolak.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses approval.');
    }
  };

  const handlePrintRoster = () => {
    const rows = rosterPeople.map((p) => {
      const cells = weekDays.map((d) => {
        const s = shifts.find(
          (x) =>
            x.dateKey === d.dateKey &&
            x.staffName.trim().toLowerCase() === p.name.trim().toLowerCase()
        );
        if (!s) return { label: '', time: '' };
        const m = SHIFT_META[s.shiftType] || SHIFT_META.opening;
        return {
          label: m.label,
          time: s.shiftType === 'off' ? 'Libur' : `${s.startTime}–${s.endTime}`,
        };
      });
      return { staffName: p.name, role: p.role, cells };
    });
    const ok = printShiftRosterPdf(storeName, weekLabel, weekDays, rows);
    onToast(ok ? 'Roster mingguan siap dicetak / simpan PDF.' : 'Gagal membuka pratinjau cetak.');
  };

  const weekShiftCount = useMemo(
    () => shifts.filter((s) => s.dateKey >= weekDays[0].dateKey && s.dateKey <= weekDays[6].dateKey).length,
    [shifts, weekDays]
  );

  return (
    <div className="space-y-5">
      {isManagerOrOwner && pendingSwaps.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2.5">
          <div className="font-bold text-xs text-amber-900 inline-flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4" /> Permintaan Tukar Shift Menunggu Persetujuan ({pendingSwaps.length})
          </div>
          <div className="space-y-2">
            {pendingSwaps.map((sw) => (
              <div key={sw.id} className="bg-white border border-amber-200/80 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#14261C]">{sw.staffName}</span>
                  <span className="text-neutral-600"> → {sw.swapTargetStaffName || '-'} · {sw.dateKey} ({sw.shiftType} {sw.startTime}-{sw.endTime})</span>
                  {sw.swapReason && <div className="text-[11px] text-neutral-500">Alasan: {sw.swapReason}</div>}
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => void handleReviewSwap(sw.id, 'approve')} className="px-3 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                  <button type="button" onClick={() => void handleReviewSwap(sw.id, 'reject')} className="px-3 py-1 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[11px] font-semibold cursor-pointer">Tolak</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isManagerOrOwner && (
        <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-[#14261C] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#EA580C]" />
              {editingShift ? `Edit Jadwal Shift (${editingShift.staffName})` : 'Tambah Jadwal Shift'}
            </div>
            {editingShift && (
              <button type="button" onClick={resetForm} className="text-xs text-neutral-500 hover:text-[#14261C] underline cursor-pointer">
                Batal Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              required
              list="koji-staff-list"
              value={staffName}
              onChange={(e) => {
                setStaffName(e.target.value);
                const m = staffOptions.find((o) => o.name === e.target.value);
                if (m) setRole(m.role);
              }}
              placeholder="Nama karyawan"
              className="px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <datalist id="koji-staff-list">
              {rosterPeople.map((o) => <option key={o.name} value={o.name} />)}
            </datalist>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs">
              <option value="barista">Barista</option>
              <option value="kasir">Kasir</option>
              <option value="runner">Runner</option>
              <option value="warehouse">Warehouse</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
            </select>
            <input type="date" value={dateKey} onChange={(e) => setDateKey(e.target.value)} className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs" />
            <select
              value={shiftType}
              onChange={(e) => applyShiftPreset(e.target.value as ErpShiftSchedule['shiftType'])}
              className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
            >
              <option value="opening">Opening (08:00–16:00)</option>
              <option value="mid">Mid-Shift (12:00–20:00)</option>
              <option value="closing">Closing (15:00–23:00)</option>
              <option value="off">Libur / Off</option>
            </select>
            <div className="flex gap-1">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={shiftType === 'off'} className="w-1/2 px-2 py-2 rounded-lg border border-neutral-200 text-xs disabled:bg-neutral-100" />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} disabled={shiftType === 'off'} className="w-1/2 px-2 py-2 rounded-lg border border-neutral-200 text-xs disabled:bg-neutral-100" />
            </div>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50">
              <Plus className="w-3.5 h-3.5" /> {editingShift ? 'Update Shift' : 'Simpan Shift'}
            </button>
          </div>
          {conflictShift && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              Peringatan: <strong>{staffName}</strong> sudah terjadwal <strong>{conflictShift.shiftType}</strong> ({conflictShift.startTime}–{conflictShift.endTime}) pada tanggal {dateKey}.
            </div>
          )}
        </form>
      )}

      {/* View Switcher + Week Toolbar */}
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-[#F7F6F2]">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${viewMode === 'week' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600'}`}
              >
                Roster Mingguan
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${viewMode === 'list' ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600'}`}
              >
                Daftar ({shifts.length})
              </button>
            </div>
            {viewMode === 'week' && (
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setWeekStart(addDays(weekStart, -7))} className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer" aria-label="Minggu sebelumnya">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => setWeekStart(getMondayOf(todayKey()))} className="px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer">
                  Minggu Ini
                </button>
                <button type="button" onClick={() => setWeekStart(addDays(weekStart, 7))} className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 cursor-pointer" aria-label="Minggu berikutnya">
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-neutral-500 ml-1 hidden sm:inline">{weekLabel} ({weekShiftCount})</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {viewMode === 'list' && (
              <>
                <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs" />
                {dateFilter && <button type="button" onClick={() => setDateFilter('')} className="text-xs text-neutral-500 underline cursor-pointer">Reset</button>}
              </>
            )}
            {viewMode === 'week' && isManagerOrOwner && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCopyPrevWeek()}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" /> Salin Minggu Lalu
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintRoster}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportCsvSafely(
                  `roster-${weekStart}.csv`,
                  ['Tanggal', 'Karyawan', 'Role', 'Shift', 'Mulai', 'Selesai', 'Status'],
                  shifts.map((s) => [s.dateKey, s.staffName, s.role, s.shiftType, s.startTime, s.endTime, s.status])
                )
              }
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>

        {viewMode === 'week' ? (
          rosterPeople.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500">Belum ada karyawan atau jadwal shift yang terdaftar.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[760px]">
                <thead className="bg-neutral-50 text-neutral-600 font-mono text-[11px]">
                  <tr>
                    <th className="text-left px-4 py-2.5 border-b border-r border-neutral-200 w-44">Karyawan</th>
                    {weekDays.map((d) => {
                      const isToday = d.dateKey === todayKey();
                      return (
                        <th key={d.dateKey} className={`text-center px-2 py-2 border-b border-r border-neutral-200 last:border-r-0 ${isToday ? 'bg-[#14261C] text-[#F7F6F2]' : ''}`}>
                          <div>{d.label}</div>
                          <div className={`text-[10px] font-normal ${isToday ? 'text-[#d6d3d1]' : 'text-neutral-400'}`}>{d.dateKey.slice(5)}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rosterPeople.map((person) => (
                    <tr key={person.name} className="border-b border-neutral-200 last:border-b-0">
                      <td className="px-4 py-2.5 border-r border-neutral-200 bg-white align-top">
                        <div className="font-bold text-[#14261C] truncate">{person.name}</div>
                        <div className="text-[10px] font-mono uppercase text-neutral-500">{person.role}</div>
                      </td>
                      {weekDays.map((d) => {
                        const cellShifts = shifts.filter(
                          (s) =>
                            s.dateKey === d.dateKey &&
                            s.staffName.trim().toLowerCase() === person.name.trim().toLowerCase()
                        );
                        return (
                          <td key={d.dateKey} className="p-1.5 border-r border-neutral-200 last:border-r-0 align-top bg-white">
                            {cellShifts.length === 0 ? (
                              isManagerOrOwner ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingShift(null);
                                    setStaffName(person.name);
                                    setRole(person.role);
                                    setDateKey(d.dateKey);
                                  }}
                                  className="w-full min-h-[48px] rounded-lg border border-dashed border-neutral-200 hover:border-[#EA580C] hover:bg-orange-50/40 text-neutral-300 hover:text-[#EA580C] flex items-center justify-center cursor-pointer transition-colors"
                                  title={`Tambah shift ${person.name} (${d.dateKey})`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <div className="min-h-[48px] flex items-center justify-center text-neutral-300">—</div>
                              )
                            ) : (
                              <div className="space-y-1">
                                {cellShifts.map((s) => {
                                  const m = SHIFT_META[s.shiftType] || SHIFT_META.opening;
                                  return (
                                    <div key={s.id} className={`rounded-lg border p-1.5 text-[10px] ${m.cls}`}>
                                      <div className="font-bold flex items-center justify-between gap-1">
                                        <span>{m.short}</span>
                                        {s.swapStatus === 'pending' && <span className="text-amber-700 font-semibold">!</span>}
                                      </div>
                                      <div className="font-mono leading-tight">
                                        {s.shiftType === 'off' ? 'Libur' : `${s.startTime}-${s.endTime}`}
                                      </div>
                                      <div className="flex items-center gap-1 mt-1 pt-1 border-t border-black/10">
                                        {isManagerOrOwner ? (
                                          <>
                                            <button type="button" onClick={() => startEdit(s)} className="hover:opacity-70 cursor-pointer" title="Edit shift">
                                              <Pencil className="w-2.5 h-2.5" />
                                            </button>
                                            <button type="button" onClick={() => void handleDeleteShift(s.id)} className="text-red-700 hover:opacity-70 cursor-pointer" title="Hapus shift">
                                              <Trash2 className="w-2.5 h-2.5" />
                                            </button>
                                          </>
                                        ) : null}
                                        <button type="button" onClick={() => setSwapShift(s)} className="ml-auto hover:opacity-70 cursor-pointer" title="Ajukan tukar shift">
                                          <ArrowLeftRight className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">Belum ada jadwal shift yang tercatat.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Tanggal</th>
                  <th className="text-left px-4 py-2.5">Karyawan</th>
                  <th className="text-left px-4 py-2.5">Shift &amp; Jam</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map((s) => {
                  const m = SHIFT_META[s.shiftType] || SHIFT_META.opening;
                  return (
                    <tr key={s.id} className="hover:bg-neutral-50">
                      <td className="px-4 py-3 font-mono">{s.dateKey}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#14261C]">{s.staffName}</div>
                        <div className="text-[11px] text-neutral-500 uppercase font-mono">{s.role}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${m.cls}`}>{m.label}</span>
                        <span className="ml-2 font-mono text-neutral-600">{s.shiftType === 'off' ? 'Libur' : `${s.startTime}–${s.endTime}`}</span>
                      </td>
                      <td className="px-4 py-3">
                        {s.swapStatus === 'pending' ? (
                          <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-[11px]">
                            Tukar → <strong>{s.swapTargetStaffName}</strong> ({s.swapReason || 'Tanpa alasan'})
                          </div>
                        ) : s.status === 'swapped' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">Ditukar ✓</span>
                        ) : (
                          <span className="text-neutral-600">Terjadwal</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {s.swapStatus === 'pending' && isManagerOrOwner ? (
                          <>
                            <button type="button" onClick={() => handleReviewSwap(s.id, 'approve')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                            <button type="button" onClick={() => handleReviewSwap(s.id, 'reject')} className="px-2.5 py-1 rounded border border-red-300 text-red-700 text-[11px] font-semibold cursor-pointer">Tolak</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => setSwapShift(s)} className="px-2 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <ArrowLeftRight className="w-3 h-3" /> Tukar
                            </button>
                            {isManagerOrOwner && (
                              <>
                                <button type="button" onClick={() => startEdit(s)} className="p-1.5 rounded border border-neutral-300 hover:bg-neutral-100 cursor-pointer" title="Edit shift">
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button type="button" onClick={() => void handleDeleteShift(s.id)} className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer" title="Hapus shift">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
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

      {swapShift && (
        <div className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4" onClick={() => setSwapShift(null)}>
          <form onSubmit={handleRequestSwap} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
            <div className="flex justify-between items-center">
              <div className="font-bold text-sm">Ajukan Tukar Shift ({swapShift.dateKey})</div>
              <button type="button" onClick={() => setSwapShift(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs text-neutral-600">Shift saat ini: <strong>{swapShift.staffName}</strong> ({swapShift.shiftType} {swapShift.startTime}–{swapShift.endTime})</div>
            <input type="text" required list="koji-staff-list" value={swapTarget} onChange={(e) => setSwapTarget(e.target.value)} placeholder="Nama karyawan pengganti" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="text" value={swapReason} onChange={(e) => setSwapReason(e.target.value)} placeholder="Alasan tukar shift" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer">Kirim Pengajuan</button>
          </form>
        </div>
      )}
    </div>
  );
}

/* ======================== DISCIPLINE SCORE ======================== */
export function DisciplineScoreTab({
  attendanceRecords,
  jobdeskSubmissions,
  shifts,
}: {
  attendanceRecords: AttendanceRecord[];
  jobdeskSubmissions: JobdeskSubmission[];
  shifts: ErpShiftSchedule[];
}) {
  const [period, setPeriod] = useState(monthKey());

  const rows = useMemo(() => {
    const map = new Map<string, {
      name: string;
      role: string;
      clockIns: number;
      clockOuts: number;
      cleaningPhotos: number;
      checklistCount: number;
      avgCompletion: number;
      redoCount: number;
      scheduledCount: number;
    }>();

    const ensure = (name: string, role: string) => {
      const k = name.trim().toLowerCase();
      if (!map.has(k)) {
        map.set(k, { name, role, clockIns: 0, clockOuts: 0, cleaningPhotos: 0, checklistCount: 0, avgCompletion: 0, redoCount: 0, scheduledCount: 0 });
      }
      return map.get(k)!;
    };

    for (const r of attendanceRecords) {
      if (!String(r.dateKey || '').startsWith(period)) continue;
      const row = ensure(r.staffName, r.staffRole);
      if (r.type === 'clock_in') row.clockIns++;
      if (r.type === 'clock_out') row.clockOuts++;
      row.cleaningPhotos += (r.cleaningPhotos || []).length;
      if (r.verificationStatus === 'redo') row.redoCount++;
    }
    for (const c of jobdeskSubmissions) {
      if (!String(c.dateKey || '').startsWith(period)) continue;
      const row = ensure(c.staffName, c.staffRole);
      row.avgCompletion = (row.avgCompletion * row.checklistCount + (c.completionRate || 0)) / (row.checklistCount + 1);
      row.checklistCount++;
      if (c.verificationStatus === 'redo') row.redoCount++;
    }
    for (const s of shifts) {
      if (!s.dateKey.startsWith(period) || s.shiftType === 'off') continue;
      ensure(s.staffName, s.role).scheduledCount++;
    }

    return Array.from(map.values()).map((r) => {
      const attendanceRate = r.scheduledCount > 0 ? Math.min(100, Math.round((r.clockIns / r.scheduledCount) * 100)) : (r.clockIns > 0 ? 100 : 0);
      const taskRate = r.checklistCount > 0 ? Math.round(r.avgCompletion) : 0;
      const photoBonus = Math.min(20, r.cleaningPhotos * 4);
      const redoPenalty = r.redoCount * 5;
      const score = Math.max(0, Math.min(100, Math.round(attendanceRate * 0.5 + taskRate * 0.3 + photoBonus - redoPenalty)));
      return { ...r, attendanceRate, taskRate, score };
    }).sort((a, b) => b.score - a.score);
  }, [attendanceRecords, jobdeskSubmissions, shifts, period]);

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
        <strong>Catatan Kebijakan:</strong> Discipline Score dihitung otomatis dari data absensi, bukti foto area 2 sesi, jadwal, dan kepatuhan checklist. Skor ini hanya menjadi <strong>indikator evaluasi bulanan</strong> — bukan dasar otomatis pemotongan gaji tanpa persetujuan dan validasi aturan yang berlaku.
      </div>
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
            <Award className="w-4 h-4 text-[#EA580C]" /> Rekap Disiplin Tim ({period})
          </div>
          <div className="flex items-center gap-2">
            <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs" />
            <button
              type="button"
              onClick={() =>
                exportCsvSafely(
                  `discipline-${period}.csv`,
                  ['Nama', 'Role', 'Masuk', 'Pulang', 'Foto Area', 'Checklist', 'Avg Tugas %', 'Revisi/Ulang', 'Skor'],
                  rows.map((r) => [r.name, r.role, r.clockIns, r.clockOuts, r.cleaningPhotos, r.checklistCount, Math.round(r.taskRate), r.redoCount, r.score])
                )
              }
              className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">Belum ada aktivitas absensi, jadwal, atau checklist pada periode {period}.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Karyawan</th>
                  <th className="text-center px-3 py-2.5">Masuk / Pulang</th>
                  <th className="text-center px-3 py-2.5">Foto Area</th>
                  <th className="text-center px-3 py-2.5">Checklist</th>
                  <th className="text-center px-3 py-2.5">Foto Ulang</th>
                  <th className="text-right px-4 py-2.5">Skor Evaluasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {rows.map((r) => (
                  <tr key={`${r.name}-${r.role}`} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#14261C]">{r.name}</div>
                      <div className="text-[11px] font-mono uppercase text-neutral-500">{r.role}</div>
                    </td>
                    <td className="px-3 py-3 text-center font-mono">{r.clockIns} / {r.clockOuts}</td>
                    <td className="px-3 py-3 text-center font-mono">{r.cleaningPhotos}</td>
                    <td className="px-3 py-3 text-center font-mono">{r.checklistCount} ({r.taskRate}%)</td>
                    <td className="px-3 py-3 text-center font-mono text-red-700">{r.redoCount}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`px-2.5 py-1 rounded-full font-mono font-bold text-xs border ${
                        r.score >= 80 ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : r.score >= 60 ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                      }`}>
                        {r.score}/100
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ======================== PAYROLL ======================== */
export function PayrollTab({
  slips,
  profiles,
  staffOptions,
  attendanceRecords = [],
  jobdeskSubmissions = [],
  shifts = [],
  storeName = 'Koji Space',
  isManagerOrOwner,
  canManageFinance,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  slips: ErpPayrollSlip[];
  profiles: ErpEmployeeProfile[];
  staffOptions: Array<{ id: string; name: string; role: string }>;
  attendanceRecords?: AttendanceRecord[];
  jobdeskSubmissions?: JobdeskSubmission[];
  shifts?: ErpShiftSchedule[];
  storeName?: string;
  isManagerOrOwner: boolean;
  canManageFinance: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [periodKey, setPeriodKey] = useState(monthKey());
  const [filterPeriod, setFilterPeriod] = useState('');
  const [includeIndividualSlips, setIncludeIndividualSlips] = useState(true);
  const [staffName, setStaffName] = useState(profiles[0]?.name || staffOptions[0]?.name || '');
  const [role, setRole] = useState(profiles[0]?.role || staffOptions[0]?.role || 'barista');
  const [baseSalary, setBaseSalary] = useState(String(profiles[0]?.baseSalary || 2500000));
  const [allowance, setAllowance] = useState(String(profiles[0]?.allowance || 300000));
  const [overtimeHours, setOvertimeHours] = useState('0');
  const [overtimeRate, setOvertimeRate] = useState(String(profiles[0]?.overtimeHourlyRate || 25000));
  const [deductionAmount, setDeductionAmount] = useState('0');
  const [deductionReason, setDeductionReason] = useState('');
  const [printSlip, setPrintSlip] = useState<ErpPayrollSlip | null>(null);
  const [busy, setBusy] = useState(false);

  const profileByName = useMemo(() => {
    const map = new Map<string, ErpEmployeeProfile>();
    for (const p of profiles) map.set(p.name.trim().toLowerCase(), p);
    return map;
  }, [profiles]);

  const liveMetrics = useMemo(
    () =>
      staffName.trim()
        ? computeStaffPeriodMetrics(staffName, periodKey, attendanceRecords, jobdeskSubmissions, shifts)
        : null,
    [staffName, periodKey, attendanceRecords, jobdeskSubmissions, shifts]
  );

  const enrichSlipWithBank = (s: ErpPayrollSlip) => {
    const prof = profileByName.get(s.staffName.trim().toLowerCase());
    return {
      ...s,
      bankName: prof?.bankName || undefined,
      bankAccount: prof?.bankAccount || undefined,
    };
  };

  const visibleSlips = useMemo(
    () => slips.filter((s) => (!filterPeriod ? true : s.periodKey === filterPeriod)),
    [slips, filterPeriod]
  );

  const batchPeriod = filterPeriod || periodKey;
  const periodSlips = useMemo(
    () => slips.filter((s) => s.periodKey === batchPeriod),
    [slips, batchPeriod]
  );

  const summaryStats = useMemo(() => {
    const draft = visibleSlips.filter((s) => s.status === 'draft').length;
    const approved = visibleSlips.filter((s) => s.status === 'approved').length;
    const paid = visibleSlips.filter((s) => s.status === 'paid').length;
    const totalNet = visibleSlips.reduce((sum, s) => sum + s.netSalary, 0);
    return { draft, approved, paid, totalNet };
  }, [visibleSlips]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || busy) return;
    setBusy(true);
    try {
      const matched = staffOptions.find((o) => o.name === staffName.trim());
      const metrics = computeStaffPeriodMetrics(staffName, periodKey, attendanceRecords, jobdeskSubmissions, shifts);
      await erpApi.generatePayroll(
        {
          periodKey,
          staffId: matched?.id || profileByName.get(staffName.trim().toLowerCase())?.staffId,
          staffName: staffName.trim(),
          role,
          attendanceDays: metrics.attendanceDays,
          lateCount: metrics.lateCount,
          absentCount: metrics.absentCount,
          disciplineScore: metrics.disciplineScore,
          baseSalary: Number(baseSalary || 0),
          allowance: Number(allowance || 0),
          overtimeHours: Number(overtimeHours || 0),
          overtimeRate: Number(overtimeRate || 0),
          deductionAmount: Number(deductionAmount || 0),
          deductionReason: deductionReason.trim(),
        },
        await resolveBearer()
      );
      setDeductionAmount('0');
      setDeductionReason('');
      setOvertimeHours('0');
      onToast(`Draft slip gaji ${staffName.trim()} (${periodKey}) berhasil dibuat.`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat slip gaji.');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchGenerate = async () => {
    if (!canManageFinance || busy) return;
    if (profiles.length === 0) {
      onToast('Belum ada profil karyawan dengan data gaji. Isi profil di tab HR terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      let created = 0;
      let skipped = 0;
      for (const prof of profiles) {
        const exists = slips.some(
          (s) =>
            s.periodKey === periodKey &&
            s.staffName.trim().toLowerCase() === prof.name.trim().toLowerCase()
        );
        if (exists) {
          skipped++;
          continue;
        }
        const m = computeStaffPeriodMetrics(prof.name, periodKey, attendanceRecords, jobdeskSubmissions, shifts);
        await erpApi.generatePayroll(
          {
            periodKey,
            staffId: prof.staffId,
            staffName: prof.name,
            role: prof.role,
            attendanceDays: m.attendanceDays,
            lateCount: m.lateCount,
            absentCount: m.absentCount,
            disciplineScore: m.disciplineScore,
            baseSalary: prof.baseSalary || 0,
            allowance: prof.allowance || 0,
            overtimeHours: m.estimatedOvertimeHours,
            overtimeRate: prof.overtimeHourlyRate || 25000,
            deductionAmount: 0,
            deductionReason: '',
          },
          bearer
        );
        created++;
      }
      onToast(
        created > 0
          ? `${created} draft slip gaji otomatis dibuat untuk ${periodKey}${skipped ? ` (${skipped} dilewati karena sudah ada)` : ''}.`
          : `Semua karyawan (${skipped}) sudah memiliki slip gaji pada periode ${periodKey}.`
      );
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat batch slip gaji.');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await erpApi.approvePayroll(id, await resolveBearer());
      onToast('Slip gaji disetujui.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyetujui.');
    }
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      await erpApi.deletePayrollDraft(id, await resolveBearer());
      onToast('Draft slip gaji dihapus.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus draft.');
    }
  };

  const handlePay = async (id: string) => {
    try {
      await erpApi.payPayroll(id, await resolveBearer());
      onToast('Gaji dibayar & otomatis tercatat ke Cashbook!');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    }
  };

  const handleExportBatchPdf = () => {
    const targetSlips = visibleSlips.length > 0 ? visibleSlips : periodSlips;
    if (targetSlips.length === 0) {
      onToast('Tidak ada slip gaji untuk diekspor ke PDF.');
      return;
    }
    const ok = printPayrollBatchPdf(
      targetSlips.map(enrichSlipWithBank),
      filterPeriod || 'Semua Periode',
      storeName,
      includeIndividualSlips
    );
    onToast(ok ? `Rekap payroll (${targetSlips.length} slip) siap disimpan sebagai PDF.` : 'Gagal membuka pratinjau cetak.');
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Total Take Home Pay</div>
          <div className="font-mono font-bold text-base text-[#14261C] mt-0.5">{formatIDR(summaryStats.totalNet)}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Draft Menunggu</div>
          <div className="font-mono font-bold text-base text-amber-700 mt-0.5">{summaryStats.draft} slip</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Siap Dibayar</div>
          <div className="font-mono font-bold text-base text-sky-700 mt-0.5">{summaryStats.approved} slip</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="text-[11px] text-neutral-500">Sudah Dibayar</div>
          <div className="font-mono font-bold text-base text-emerald-700 mt-0.5">{summaryStats.paid} slip</div>
        </div>
      </div>

      {canManageFinance && (
        <form onSubmit={handleGenerate} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-[#14261C] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#EA580C]" /> Hitung Slip Gaji Otomatis ({periodKey})
            </div>
            <button
              type="button"
              disabled={busy || profiles.length === 0}
              onClick={() => void handleBatchGenerate()}
              className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> Generate Semua Draft ({profiles.length})
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <input type="month" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input
              type="text"
              required
              list="payroll-staff-list"
              value={staffName}
              onChange={(e) => {
                setStaffName(e.target.value);
                const prof = profileByName.get(e.target.value.trim().toLowerCase());
                if (prof) {
                  setRole(prof.role);
                  setBaseSalary(String(prof.baseSalary || 0));
                  setAllowance(String(prof.allowance || 0));
                  setOvertimeRate(String(prof.overtimeHourlyRate || 25000));
                }
              }}
              placeholder="Nama karyawan"
              className="px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <datalist id="payroll-staff-list">
              {Array.from(new Set([...profiles.map((p) => p.name), ...staffOptions.map((o) => o.name)])).map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <input type="number" min="0" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} placeholder="Gaji pokok" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="Tunjangan" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" step="0.5" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} placeholder="Jam lembur" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={overtimeRate} onChange={(e) => setOvertimeRate(e.target.value)} placeholder="Tarif lembur/jam" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={deductionAmount} onChange={(e) => setDeductionAmount(e.target.value)} placeholder="Potongan sah (opsional)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="text" value={deductionReason} onChange={(e) => setDeductionReason(e.target.value)} placeholder="Dasar potongan (jika ada)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          </div>

          {liveMetrics && (
            <div className="bg-[#F7F6F2] border border-neutral-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-neutral-700">
                <span>Hadir: <strong className="font-mono text-[#14261C]">{liveMetrics.attendanceDays} hr</strong></span>
                <span>Terlambat: <strong className="font-mono text-amber-700">{liveMetrics.lateCount}x</strong></span>
                <span>Absen: <strong className="font-mono text-red-700">{liveMetrics.absentCount} hr</strong></span>
                <span>Est. Lembur: <strong className="font-mono text-sky-700">{liveMetrics.estimatedOvertimeHours} jam</strong></span>
                <span>Skor Evaluasi: <strong className="font-mono">{liveMetrics.disciplineScore}/100</strong></span>
              </div>
              {liveMetrics.estimatedOvertimeHours > 0 && (
                <button
                  type="button"
                  onClick={() => setOvertimeHours(String(liveMetrics.estimatedOvertimeHours))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-neutral-300 text-[11px] font-semibold text-[#14261C] cursor-pointer"
                >
                  Pakai {liveMetrics.estimatedOvertimeHours}j Lembur
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs text-neutral-600">
              Estimasi Take Home Pay:{' '}
              <strong className="font-mono text-[#14261C]">
                {formatIDR(Math.max(0, Number(baseSalary || 0) + Number(allowance || 0) + Number(overtimeHours || 0) * Number(overtimeRate || 0) - Number(deductionAmount || 0)))}
              </strong>
            </div>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
              Buat Draft Slip Gaji
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#14261C]">Slip Gaji ({visibleSlips.length})</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
              aria-label="Filter periode payroll"
            />
            {filterPeriod && (
              <button type="button" onClick={() => setFilterPeriod('')} className="text-xs text-neutral-500 underline cursor-pointer">
                Semua
              </button>
            )}
            <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeIndividualSlips}
                onChange={(e) => setIncludeIndividualSlips(e.target.checked)}
                className="accent-[#14261C]"
              />
              Sertakan slip per karyawan
            </label>
            <button
              type="button"
              onClick={handleExportBatchPdf}
              className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Ekspor Rekap PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportCsvSafely(
                  `payroll-${filterPeriod || 'all'}.csv`,
                  ['Periode', 'Nama', 'Role', 'Hadir', 'Telat', 'Absen', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Potongan', 'Gaji Bersih', 'Status'],
                  visibleSlips.map((s) => [s.periodKey, s.staffName, s.role, s.attendanceDays, s.lateCount, s.absentCount, s.baseSalary, s.allowance, s.overtimePay, s.deductionAmount, s.netSalary, s.status])
                )
              }
              className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>
        {visibleSlips.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">Belum ada slip gaji yang sesuai filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Periode</th>
                  <th className="text-left px-4 py-2.5">Karyawan</th>
                  <th className="text-center px-2 py-2.5">H/T/A</th>
                  <th className="text-right px-3 py-2.5">Pokok + Tunj.</th>
                  <th className="text-right px-3 py-2.5">Lembur</th>
                  <th className="text-right px-3 py-2.5">Potongan</th>
                  <th className="text-right px-3 py-2.5">Net Pay</th>
                  <th className="text-center px-3 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {visibleSlips.map((s) => (
                  <tr key={s.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-mono">{s.periodKey}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#14261C]">{s.staffName}</div>
                      <div className="text-[10px] text-neutral-500 uppercase font-mono">{s.role}</div>
                    </td>
                    <td className="px-2 py-3 text-center font-mono text-[11px]">{s.attendanceDays}/{s.lateCount}/{s.absentCount}</td>
                    <td className="px-3 py-3 text-right font-mono">{formatIDR(s.baseSalary + s.allowance)}</td>
                    <td className="px-3 py-3 text-right font-mono">{formatIDR(s.overtimePay)}</td>
                    <td className="px-3 py-3 text-right font-mono text-red-700">{s.deductionAmount > 0 ? `-${formatIDR(s.deductionAmount)}` : '—'}</td>
                    <td className="px-3 py-3 text-right font-mono font-bold">{formatIDR(s.netSalary)}</td>
                    <td className="px-3 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${
                        s.status === 'paid' ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : s.status === 'approved' ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>{s.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      {s.status === 'draft' && isManagerOrOwner && (
                        <>
                          <button type="button" onClick={() => handleApprove(s.id)} className="px-2.5 py-1 rounded bg-sky-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                          <button type="button" onClick={() => void handleDeleteDraft(s.id)} className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer" title="Hapus draft">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {s.status === 'approved' && canManageFinance && (
                        <button type="button" onClick={() => handlePay(s.id)} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Bayar</button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const ok = printPayslipPdf(enrichSlipWithBank(s), storeName);
                          onToast(ok ? `Slip gaji ${s.staffName} siap disimpan sebagai PDF.` : 'Gagal membuka pratinjau cetak.');
                        }}
                        className="px-2 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Cetak PDF langsung"
                      >
                        <Printer className="w-3 h-3" /> PDF
                      </button>
                      <button type="button" onClick={() => setPrintSlip(s)} className="px-2 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <FileText className="w-3 h-3" /> Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {printSlip && (
        <div className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-4" onClick={() => setPrintSlip(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <div className="font-bold text-base text-[#14261C]">SLIP GAJI {storeName.toUpperCase()}</div>
                <div className="text-xs font-mono text-neutral-500">Periode {printSlip.periodKey} · {printSlip.id}</div>
              </div>
              <button type="button" onClick={() => setPrintSlip(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs space-y-1.5">
              <div className="flex justify-between"><span>Karyawan</span><strong>{printSlip.staffName} ({printSlip.role.toUpperCase()})</strong></div>
              <div className="flex justify-between"><span>Kehadiran</span><span className="font-mono">{printSlip.attendanceDays} hr · Telat {printSlip.lateCount}x · Absen {printSlip.absentCount}x</span></div>
              <div className="flex justify-between"><span>Discipline Score (Info)</span><span className="font-mono">{printSlip.disciplineScore}/100</span></div>
              {(() => {
                const prof = profileByName.get(printSlip.staffName.trim().toLowerCase());
                return prof?.bankName || prof?.bankAccount ? (
                  <div className="flex justify-between"><span>Rekening Transfer</span><span className="font-mono">{[prof.bankName, prof.bankAccount].filter(Boolean).join(' · ')}</span></div>
                ) : null;
              })()}
              <div className="flex justify-between border-t pt-1.5"><span>Gaji Pokok</span><span className="font-mono">{formatIDR(printSlip.baseSalary)}</span></div>
              <div className="flex justify-between"><span>Tunjangan</span><span className="font-mono">{formatIDR(printSlip.allowance)}</span></div>
              <div className="flex justify-between"><span>Lembur ({printSlip.overtimeHours} jam)</span><span className="font-mono">{formatIDR(printSlip.overtimePay)}</span></div>
              <div className="flex justify-between text-red-700"><span>Potongan ({printSlip.deductionReason || '—'})</span><span className="font-mono">-{formatIDR(printSlip.deductionAmount)}</span></div>
              <div className="flex justify-between border-t pt-2 font-bold text-sm"><span>TOTAL DITERIMA</span><span className="font-mono">{formatIDR(printSlip.netSalary)}</span></div>
              <div className="flex justify-between text-[11px] text-neutral-500 pt-1">
                <span>Status</span>
                <span className="uppercase">{printSlip.status} {printSlip.paidAt ? `· ${formatKojiDateTime(printSlip.paidAt)}` : ''}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const ok = printPayslipPdf(enrichSlipWithBank(printSlip), storeName);
                onToast(ok ? `Slip gaji ${printSlip.staffName} siap dicetak / simpan PDF.` : 'Gagal membuka pratinjau cetak.');
              }}
              className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
