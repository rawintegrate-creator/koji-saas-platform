import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Printer,
  Wallet,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  JobdeskSubmission,
  StaffRole,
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

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthKey() {
  return todayKey().slice(0, 7);
}

const SHIFT_META: Record<ErpShiftSchedule['shiftType'], { label: string; cls: string }> = {
  opening: { label: 'Opening', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  mid: { label: 'Mid-Shift', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  closing: { label: 'Closing', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  off: { label: 'Libur / Off', cls: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
};

/* ======================== SHIFT SCHEDULE ======================== */
export function ShiftScheduleTab({
  shifts,
  staffOptions,
  isManagerOrOwner,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  shifts: ErpShiftSchedule[];
  staffOptions: Array<{ id: string; name: string; role: string }>;
  isManagerOrOwner: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [dateFilter, setDateFilter] = useState('');
  const [staffName, setStaffName] = useState(staffOptions[0]?.name || '');
  const [role, setRole] = useState(staffOptions[0]?.role || 'barista');
  const [dateKey, setDateKey] = useState(todayKey());
  const [shiftType, setShiftType] = useState<ErpShiftSchedule['shiftType']>('opening');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');
  const [busy, setBusy] = useState(false);

  const [swapShift, setSwapShift] = useState<ErpShiftSchedule | null>(null);
  const [swapTarget, setSwapTarget] = useState('');
  const [swapReason, setSwapReason] = useState('');

  const filtered = useMemo(
    () => shifts.filter((s) => (!dateFilter ? true : s.dateKey === dateFilter)),
    [shifts, dateFilter]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || busy) return;
    setBusy(true);
    try {
      const matched = staffOptions.find((o) => o.name === staffName.trim());
      await erpApi.createShift(
        { staffId: matched?.id, staffName: staffName.trim(), role, dateKey, shiftType, startTime, endTime },
        await resolveBearer()
      );
      onToast('Jadwal shift berhasil disimpan.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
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

  return (
    <div className="space-y-5">
      {isManagerOrOwner && (
        <form onSubmit={handleCreate} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="font-bold text-sm text-[#14261C] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#EA580C]" /> Tambah Jadwal Shift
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
              {staffOptions.map((o) => <option key={o.id} value={o.name} />)}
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
              onChange={(e) => {
                const v = e.target.value as ErpShiftSchedule['shiftType'];
                setShiftType(v);
                if (v === 'opening') { setStartTime('08:00'); setEndTime('16:00'); }
                else if (v === 'mid') { setStartTime('12:00'); setEndTime('20:00'); }
                else if (v === 'closing') { setStartTime('15:00'); setEndTime('23:00'); }
              }}
              className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
            >
              <option value="opening">Opening</option>
              <option value="mid">Mid-Shift</option>
              <option value="closing">Closing</option>
              <option value="off">Libur / Off</option>
            </select>
            <div className="flex gap-1">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-1/2 px-2 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-1/2 px-2 py-2 rounded-lg border border-neutral-200 text-xs" />
            </div>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50">
              <Plus className="w-3.5 h-3.5" /> Simpan Shift
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#14261C]">Daftar Jadwal &amp; Tukar Shift ({filtered.length})</div>
          <div className="flex items-center gap-2">
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs" />
            {dateFilter && <button type="button" onClick={() => setDateFilter('')} className="text-xs text-neutral-500 underline cursor-pointer">Reset</button>}
          </div>
        </div>
        {filtered.length === 0 ? (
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
                        <span className="ml-2 font-mono text-neutral-600">{s.startTime}–{s.endTime}</span>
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
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {s.swapStatus === 'pending' && isManagerOrOwner ? (
                          <>
                            <button type="button" onClick={() => handleReviewSwap(s.id, 'approve')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                            <button type="button" onClick={() => handleReviewSwap(s.id, 'reject')} className="px-2.5 py-1 rounded border border-red-300 text-red-700 text-[11px] font-semibold cursor-pointer">Tolak</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setSwapShift(s)} className="px-2.5 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <ArrowLeftRight className="w-3 h-3" /> Tukar
                          </button>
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
            <input type="text" required value={swapTarget} onChange={(e) => setSwapTarget(e.target.value)} placeholder="Nama karyawan pengganti" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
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
  isManagerOrOwner,
  canManageFinance,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  slips: ErpPayrollSlip[];
  profiles: ErpEmployeeProfile[];
  staffOptions: Array<{ id: string; name: string; role: string }>;
  isManagerOrOwner: boolean;
  canManageFinance: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [periodKey, setPeriodKey] = useState(monthKey());
  const [staffName, setStaffName] = useState(staffOptions[0]?.name || '');
  const [role, setRole] = useState(staffOptions[0]?.role || 'barista');
  const [baseSalary, setBaseSalary] = useState('2500000');
  const [allowance, setAllowance] = useState('300000');
  const [overtimeHours, setOvertimeHours] = useState('0');
  const [overtimeRate, setOvertimeRate] = useState('25000');
  const [deductionAmount, setDeductionAmount] = useState('0');
  const [deductionReason, setDeductionReason] = useState('');
  const [printSlip, setPrintSlip] = useState<ErpPayrollSlip | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || busy) return;
    setBusy(true);
    try {
      const matched = staffOptions.find((o) => o.name === staffName.trim());
      await erpApi.generatePayroll(
        {
          periodKey,
          staffId: matched?.id,
          staffName: staffName.trim(),
          role,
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
      onToast('Draft slip gaji berhasil dibuat.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat slip gaji.');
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

  const handlePay = async (id: string) => {
    try {
      await erpApi.payPayroll(id, await resolveBearer());
      onToast('Gaji dibayar & otomatis tercatat ke Cashbook!');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    }
  };

  const totalNet = slips.reduce((s, x) => s + x.netSalary, 0);

  return (
    <div className="space-y-5">
      {canManageFinance && (
        <form onSubmit={handleGenerate} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="font-bold text-sm text-[#14261C] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#EA580C]" /> Hitung Slip Gaji Baru ({periodKey})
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
                const prof = profiles.find((p) => p.name === e.target.value);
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
              {staffOptions.map((o) => <option key={o.id} value={o.name} />)}
            </datalist>
            <input type="number" min="0" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} placeholder="Gaji pokok" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="Tunjangan" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" step="0.5" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} placeholder="Jam lembur" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={overtimeRate} onChange={(e) => setOvertimeRate(e.target.value)} placeholder="Tarif lembur/jam" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={deductionAmount} onChange={(e) => setDeductionAmount(e.target.value)} placeholder="Potongan sah (opsional)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="text" value={deductionReason} onChange={(e) => setDeductionReason(e.target.value)} placeholder="Dasar potongan (jika ada)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          </div>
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
          <div className="font-bold text-sm text-[#14261C]">Slip Gaji ({slips.length}) · Total {formatIDR(totalNet)}</div>
          <button
            type="button"
            onClick={() =>
              exportCsvSafely(
                `payroll-${periodKey}.csv`,
                ['Periode', 'Nama', 'Role', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Potongan', 'Gaji Bersih', 'Status'],
                slips.map((s) => [s.periodKey, s.staffName, s.role, s.baseSalary, s.allowance, s.overtimePay, s.deductionAmount, s.netSalary, s.status])
              )
            }
            className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
        {slips.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">Belum ada slip gaji yang dibuat.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Periode</th>
                  <th className="text-left px-4 py-2.5">Karyawan</th>
                  <th className="text-right px-3 py-2.5">Pokok + Tunj.</th>
                  <th className="text-right px-3 py-2.5">Lembur</th>
                  <th className="text-right px-3 py-2.5">Potongan</th>
                  <th className="text-right px-3 py-2.5">Net Pay</th>
                  <th className="text-center px-3 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {slips.map((s) => (
                  <tr key={s.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-mono">{s.periodKey}</td>
                    <td className="px-4 py-3 font-bold text-[#14261C]">{s.staffName}</td>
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
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {s.status === 'draft' && isManagerOrOwner && (
                        <button type="button" onClick={() => handleApprove(s.id)} className="px-2.5 py-1 rounded bg-sky-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                      )}
                      {s.status === 'approved' && canManageFinance && (
                        <button type="button" onClick={() => handlePay(s.id)} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Bayar</button>
                      )}
                      <button type="button" onClick={() => setPrintSlip(s)} className="px-2.5 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <FileText className="w-3 h-3" /> Slip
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
                <div className="font-bold text-base text-[#14261C]">SLIP GAJI KOJI SPACE</div>
                <div className="text-xs font-mono text-neutral-500">Periode {printSlip.periodKey} · {printSlip.id}</div>
              </div>
              <button type="button" onClick={() => setPrintSlip(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs space-y-1.5">
              <div className="flex justify-between"><span>Karyawan</span><strong>{printSlip.staffName}</strong></div>
              <div className="flex justify-between"><span>Gaji Pokok</span><span className="font-mono">{formatIDR(printSlip.baseSalary)}</span></div>
              <div className="flex justify-between"><span>Tunjangan</span><span className="font-mono">{formatIDR(printSlip.allowance)}</span></div>
              <div className="flex justify-between"><span>Lembur ({printSlip.overtimeHours} jam)</span><span className="font-mono">{formatIDR(printSlip.overtimePay)}</span></div>
              <div className="flex justify-between text-red-700"><span>Potongan ({printSlip.deductionReason || '—'})</span><span className="font-mono">-{formatIDR(printSlip.deductionAmount)}</span></div>
              <div className="flex justify-between border-t pt-2 font-bold text-sm"><span>TOTAL DITERIMA</span><span className="font-mono">{formatIDR(printSlip.netSalary)}</span></div>
              <div className="flex justify-between text-[11px] text-neutral-500 pt-1">
                <span>Status</span>
                <span className="uppercase">{printSlip.status} {printSlip.paidAt ? `· ${formatKojiDateTime(printSlip.paidAt)}` : ''}</span>
              </div>
            </div>
            <button type="button" onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
