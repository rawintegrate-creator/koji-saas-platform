import React, { useState } from 'react';
import { Pencil, Plus, UserCheck, X } from 'lucide-react';
import { formatIDR } from '../../data/kojiOpsData';
import { erpApi, type ErpEmployeeProfile } from '../../services/erpService';

export function EmployeeProfilesPanel({
  profiles,
  staffOptions,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  profiles: ErpEmployeeProfile[];
  staffOptions: Array<{ id: string; name: string; role: string; email?: string }>;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [staffId, setStaffId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('barista');
  const [division, setDivision] = useState('Bar & Coffee');
  const [employmentStatus, setEmploymentStatus] = useState<ErpEmployeeProfile['employmentStatus']>('kontrak');
  const [baseSalary, setBaseSalary] = useState('2800000');
  const [allowance, setAllowance] = useState('300000');
  const [overtimeHourlyRate, setOvertimeHourlyRate] = useState('25000');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [busy, setBusy] = useState(false);

  const openNew = (preset?: { id: string; name: string; role: string; email?: string }) => {
    setStaffId(preset?.id || '');
    setName(preset?.name || '');
    setEmail(preset?.email || '');
    setPhone('');
    setRole(preset?.role || 'barista');
    setDivision('Bar & Coffee');
    setEmploymentStatus('kontrak');
    setBaseSalary('2800000');
    setAllowance('300000');
    setOvertimeHourlyRate('25000');
    setBankName('');
    setBankAccount('');
    setOpen(true);
  };

  const openEdit = (p: ErpEmployeeProfile) => {
    setStaffId(p.staffId);
    setName(p.name);
    setEmail(p.email || '');
    setPhone(p.phone || '');
    setRole(p.role || 'barista');
    setDivision(p.division || 'Operasional');
    setEmploymentStatus(p.employmentStatus || 'kontrak');
    setBaseSalary(String(p.baseSalary || 0));
    setAllowance(String(p.allowance || 0));
    setOvertimeHourlyRate(String(p.overtimeHourlyRate || 25000));
    setBankName(p.bankName || '');
    setBankAccount(p.bankAccount || '');
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const id = staffId.trim() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await erpApi.saveEmployee(
        id,
        {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          role,
          division: division.trim(),
          employmentStatus,
          baseSalary: Number(baseSalary || 0),
          allowance: Number(allowance || 0),
          overtimeHourlyRate: Number(overtimeHourlyRate || 0),
          bankName: bankName.trim(),
          bankAccount: bankAccount.trim(),
        },
        await resolveBearer()
      );
      onToast(`Profil HR & WA ${name.trim()} berhasil disimpan.`);
      setOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan profil karyawan.');
    } finally {
      setBusy(false);
    }
  };

  const unprofiledStaff = staffOptions.filter(
    (s) => !profiles.some((p) => p.staffId === s.id || p.name.toLowerCase() === s.name.toLowerCase())
  );

  return (
    <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#EA580C]" /> Profil Karyawan, Gaji &amp; Nomor WhatsApp ({profiles.length})
          </div>
          <div className="text-[11px] text-neutral-500">
            Data ini dipakai otomatis oleh Batch Payroll, Slip Gaji PDF, dan pengiriman Surat Peringatan (SP) ke WhatsApp.
          </div>
        </div>
        <button
          type="button"
          onClick={() => openNew()}
          className="px-3.5 py-2 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Profil
        </button>
      </div>

      {unprofiledStaff.length > 0 && (
        <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-amber-900 font-semibold">Belum punya profil gaji/WA:</span>
          {unprofiledStaff.slice(0, 6).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => openNew(s)}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-semibold cursor-pointer"
            >
              + {s.name}
            </button>
          ))}
        </div>
      )}

      {profiles.length === 0 ? (
        <div className="p-8 text-center text-xs text-neutral-500">
          Belum ada profil karyawan. Klik <strong>Tambah Profil</strong> untuk mengatur gaji pokok, rekening bank, dan nomor WhatsApp tim.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
              <tr>
                <th className="text-left px-4 py-2.5">Karyawan</th>
                <th className="text-left px-3 py-2.5">Nomor WA</th>
                <th className="text-right px-3 py-2.5">Gaji Pokok</th>
                <th className="text-right px-3 py-2.5">Tunjangan</th>
                <th className="text-right px-3 py-2.5">Lembur/Jam</th>
                <th className="text-left px-3 py-2.5">Rekening</th>
                <th className="text-right px-4 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {profiles.map((p) => (
                <tr key={p.staffId} className="hover:bg-neutral-50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#14261C]">{p.name}</div>
                    <div className="text-[10px] font-mono uppercase text-neutral-500">{p.role} · {p.employmentStatus}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px]">{p.phone || <span className="text-amber-700">Belum diisi</span>}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatIDR(p.baseSalary)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatIDR(p.allowance)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatIDR(p.overtimeHourlyRate)}</td>
                  <td className="px-3 py-3 font-mono text-[11px]">{p.bankName || p.bankAccount ? `${p.bankName} ${p.bankAccount}`.trim() : '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => openEdit(p)} className="px-2.5 py-1 rounded border border-neutral-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="font-bold text-sm text-[#14261C]">Profil Karyawan, Gaji &amp; WhatsApp</div>
              <button type="button" onClick={() => setOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama lengkap *" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="No. WA (0812xxxx)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (opsional)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <select value={role} onChange={(e) => setRole(e.target.value)} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs">
                <option value="barista">Barista</option>
                <option value="kasir">Kasir</option>
                <option value="runner">Runner</option>
                <option value="warehouse">Warehouse</option>
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
              </select>
              <input type="text" value={division} onChange={(e) => setDivision(e.target.value)} placeholder="Divisi" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <select value={employmentStatus} onChange={(e) => setEmploymentStatus(e.target.value as ErpEmployeeProfile['employmentStatus'])} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs">
                <option value="tetap">Tetap</option>
                <option value="kontrak">Kontrak</option>
                <option value="part_time">Part-Time</option>
                <option value="probation">Probation</option>
              </select>
              <input type="number" min="0" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} placeholder="Gaji pokok (Rp)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="number" min="0" value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="Tunjangan (Rp)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="number" min="0" value={overtimeHourlyRate} onChange={(e) => setOvertimeHourlyRate(e.target.value)} placeholder="Tarif lembur/jam (Rp)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Nama Bank (BCA/Mandiri/dll)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
              <input type="text" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} placeholder="No. Rekening" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs sm:col-span-2 font-mono" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border border-neutral-300 text-xs font-semibold cursor-pointer">Batal</button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
                Simpan Profil
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
