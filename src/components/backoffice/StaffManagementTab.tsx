import React, { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import type { AdminUser, StaffRole } from '../../data/kojiOpsData';
import { BOOTSTRAP_ADMIN_EMAIL, isBootstrapOwnerEmail } from '../../firebase';
import type { PortalStaffAccount } from '../../services/staffPortalAuthService';

interface StaffManagementTabProps {
  portalAccounts: PortalStaffAccount[];
  loadingPortalAccounts: boolean;
  portalActionBusyId: string | null;
  approvalDrafts: Record<string, { role: StaffRole; area: string }>;
  setApprovalDrafts: React.Dispatch<
    React.SetStateAction<Record<string, { role: StaffRole; area: string }>>
  >;
  rejectingStaffId: string | null;
  setRejectingStaffId: (id: string | null) => void;
  rejectReason: string;
  setRejectReason: (reason: string) => void;
  isOwner: boolean;
  admins: AdminUser[];
  activeStaffUid: string;
  onRefresh: () => void;
  onApprove: (acc: PortalStaffAccount) => void;
  onReject: (acc: PortalStaffAccount) => void;
  onTogglePortalActive: (acc: PortalStaffAccount) => void;
  onDeletePortalAccount: (acc: PortalStaffAccount) => void;
  onToggleStaffActive: (adm: AdminUser) => void;
  onDeleteStaff: (id: string) => void;
  newStaffUid: string;
  setNewStaffUid: (v: string) => void;
  newStaffName: string;
  setNewStaffName: (v: string) => void;
  newStaffArea: string;
  setNewStaffArea: (v: string) => void;
  newStaffEmail: string;
  setNewStaffEmail: (v: string) => void;
  newStaffRole: StaffRole;
  setNewStaffRole: (v: StaffRole) => void;
  onAddStaff: (e: React.FormEvent) => void;
  onUpdateRole?: (acc: PortalStaffAccount, nextRole: StaffRole) => Promise<void>;
  onResetStaffPassword?: (acc: PortalStaffAccount, newPassword: string) => Promise<void>;
  activeStaffEmail?: string;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
}

export function StaffManagementTab({
  portalAccounts,
  loadingPortalAccounts,
  portalActionBusyId,
  approvalDrafts,
  setApprovalDrafts,
  rejectingStaffId,
  setRejectingStaffId,
  rejectReason,
  setRejectReason,
  isOwner,
  admins,
  activeStaffUid,
  onRefresh,
  onApprove,
  onReject,
  onTogglePortalActive,
  onDeletePortalAccount,
  onToggleStaffActive,
  onDeleteStaff,
  newStaffUid,
  setNewStaffUid,
  newStaffName,
  setNewStaffName,
  newStaffArea,
  setNewStaffArea,
  newStaffEmail,
  setNewStaffEmail,
  newStaffRole,
  setNewStaffRole,
  onAddStaff,
  onUpdateRole,
  onResetStaffPassword,
  activeStaffEmail,
  onChangePassword,
}: StaffManagementTabProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<PortalStaffAccount | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetErr, setResetErr] = useState<string | null>(null);

  const pendingAccounts = portalAccounts.filter((a) => a.status === 'pending');
  const reviewedAccounts = portalAccounts.filter((a) => a.status !== 'pending');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePassword) return;
    setPwError(null);
    setPwSuccess(null);
    if (newPassword.length < 8) {
      setPwError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('Konfirmasi password baru belum cocok.');
      return;
    }
    setPwBusy(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwSuccess('Password berhasil diperbarui.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal memperbarui password.');
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Khusus Akun &amp; Hak Akses (RBAC):</strong> Halaman ini mengatur akun login, reset password, status aktif, dan role sistem. Data operasional HR (absensi, shift, checklist, disiplin, &amp; payroll) berada di menu <strong>Tim &amp; HR</strong>.
        </span>
      </div>

      {/* Pending Approval Queue */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
          <div>
            <h2 className="font-bold text-base m-0 flex items-center gap-2 text-[#14261C]">
              Antrean Persetujuan Akun Baru
              {pendingAccounts.length > 0 && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#EA580C] text-white font-bold">
                  {pendingAccounts.length} Menunggu
                </span>
              )}
            </h2>
            <p className="text-xs text-neutral-500 m-0 mt-0.5">
              Pendaftar baru dari halaman portal tidak dapat masuk sebelum disetujui Owner.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingPortalAccounts}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-[#F7F6F2] hover:bg-neutral-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPortalAccounts ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {pendingAccounts.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 text-xs text-neutral-600">
            Belum ada permintaan akses tim baru yang menunggu approval saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pendingAccounts.map((acc) => {
              const draft = approvalDrafts[acc.id] || {
                role: acc.requestedRole || 'barista',
                area: acc.area || 'Bar Espresso',
              };
              const busy = portalActionBusyId === acc.id;
              const isRejecting = rejectingStaffId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="p-4 rounded-xl border border-[#EA580C]/35 bg-[#FFF8F3] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#14261C] truncate">{acc.name}</div>
                      <div className="text-xs font-mono text-neutral-700 truncate">{acc.email}</div>
                      <div className="text-xs text-neutral-600 mt-0.5">
                        WA/HP: <span className="font-mono font-semibold">{acc.phone}</span> · Metode:{' '}
                        <span className="uppercase font-semibold">{acc.authMethod}</span>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold shrink-0">
                      Pending
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Role Disetujui
                      </label>
                      <select
                        value={draft.role}
                        onChange={(e) =>
                          setApprovalDrafts((prev) => ({
                            ...prev,
                            [acc.id]: { ...draft, role: e.target.value as StaffRole },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-semibold"
                      >
                        <option value="barista">Barista Lapangan</option>
                        <option value="kasir">Kasir / Frontliner</option>
                        <option value="runner">Runner / Kitchen</option>
                        <option value="warehouse">Warehouse / Gudang</option>
                        <option value="admin">Admin / Finance</option>
                        <option value="manager">Store Manager</option>
                        {isOwner && <option value="owner">Co-Owner</option>}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Area Tugas
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={draft.area}
                        onChange={(e) =>
                          setApprovalDrafts((prev) => ({
                            ...prev,
                            [acc.id]: { ...draft, area: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      />
                    </div>
                  </div>

                  {isRejecting ? (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        maxLength={200}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Alasan penolakan (opsional)..."
                        className="w-full px-3 py-2 rounded-lg border border-red-200 bg-white text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onReject(acc)}
                          className="flex-1 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Konfirmasi Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingStaffId(null);
                            setRejectReason('');
                          }}
                          className="py-2 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-semibold cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApprove(acc)}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Setujui &amp; Aktifkan
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejectingStaffId(acc.id);
                          setRejectReason('');
                        }}
                        className="py-2 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
          <h2 className="font-bold text-base m-0">Tim Portal Email &amp; RBAC Aktif</h2>
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
            <div className="font-bold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Owner Utama (Super Admin RBAC)
            </div>
            <div className="font-mono text-emerald-900 break-all">
              kojispace@gmail.com · {BOOTSTRAP_ADMIN_EMAIL} · cultureterate@gmail.com
            </div>
            <div className="text-emerald-800">
              Akses penuh: Approval Tim, Laporan Shift, Katalog, Order Management, QR Meja &amp; CMS Studio.
            </div>
          </div>

          <div className="divide-y divide-neutral-200">
            {reviewedAccounts.length === 0 ? (
              <div className="py-4 text-xs text-neutral-500">
                Belum ada akun portal email/password yang disetujui.
              </div>
            ) : (
              reviewedAccounts.map((acc) => (
                <div key={acc.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{acc.name}</span>
                      <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#14261C]/10 text-[#14261C] font-bold">
                        {acc.role}
                      </span>
                      <span className="text-[11px] text-neutral-500">{acc.area}</span>
                      {acc.status === 'rejected' && (
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-red-100 text-red-800">
                          Ditolak
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-neutral-500 truncate">{acc.email}</div>
                    <div className="text-[11px] font-mono text-neutral-400">
                      WA: {acc.phone} · {acc.authMethod.toUpperCase()}
                    </div>
                  </div>
                  {isOwner && !isBootstrapOwnerEmail(acc.email) && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {acc.status === 'approved' && onUpdateRole && (
                        <select
                          aria-label={`Ubah role ${acc.name}`}
                          value={acc.role}
                          disabled={portalActionBusyId === acc.id}
                          onChange={(e) => void onUpdateRole(acc, e.target.value as StaffRole)}
                          className="px-2 py-1 rounded border border-neutral-200 bg-white text-[11px] font-semibold"
                        >
                          <option value="barista">Barista</option>
                          <option value="kasir">Kasir</option>
                          <option value="runner">Runner</option>
                          <option value="warehouse">Warehouse</option>
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                          <option value="owner">Owner</option>
                        </select>
                      )}
                      {acc.status === 'approved' && onResetStaffPassword && (
                        <button
                          type="button"
                          disabled={portalActionBusyId === acc.id}
                          onClick={() => {
                            setResetTarget(acc);
                            setResetPw('');
                            setResetErr(null);
                          }}
                          className="px-2 py-1 rounded text-[11px] font-semibold border border-neutral-200 bg-[#F7F6F2] hover:bg-neutral-100 text-[#14261C] inline-flex items-center gap-1 cursor-pointer"
                          title="Reset password akun ini"
                        >
                          <KeyRound className="w-3 h-3" /> Reset PW
                        </button>
                      )}
                      {acc.status === 'approved' && (
                        <button
                          type="button"
                          disabled={portalActionBusyId === acc.id}
                          onClick={() => onTogglePortalActive(acc)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                            acc.active
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                          }`}
                        >
                          {acc.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={portalActionBusyId === acc.id}
                        onClick={() => onDeletePortalAccount(acc)}
                        className="p-2 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                        aria-label="Hapus staff portal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {admins.length > 0 && (
            <div className="pt-3 border-t border-neutral-200 space-y-2">
              <div className="text-xs font-bold text-neutral-700">Direktori Firebase UID (Live Sync)</div>
              <div className="divide-y divide-neutral-200">
                {admins.map((adm) => (
                  <div key={adm.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{adm.name}</span>
                        <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#14261C]/10 text-[#14261C] font-bold">
                          {adm.role}
                        </span>
                        <span className="text-[11px] text-neutral-500">{adm.area || 'Lapangan'}</span>
                      </div>
                      <div className="text-xs font-mono text-neutral-500 truncate">{adm.email}</div>
                      <div className="text-[11px] font-mono text-neutral-400 truncate">UID: {adm.id}</div>
                    </div>
                    {isOwner && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleStaffActive(adm)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                            adm.active
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                          }`}
                        >
                          {adm.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                        {adm.id && adm.id !== activeStaffUid && (
                          <button
                            type="button"
                            onClick={() => onDeleteStaff(adm.id!)}
                            className="p-2 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                            aria-label="Hapus staff"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {isOwner && (
          <form
            onSubmit={onAddStaff}
            className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-bold text-base m-0">Tambah Tim via Firebase UID</h2>
            <p className="text-xs text-neutral-500 m-0 leading-relaxed">
              <strong>Matriks RBAC:</strong><br />
              • <strong>Manager</strong>: Seluruh Operasional, Approval, Audit &amp; Pengaturan<br />
              • <strong>Admin / Finance</strong>: HR, Payroll, Cashbook, Laporan, PO &amp; Supplier<br />
              • <strong>Warehouse</strong>: Stok Bahan, Gudang Pusat, Transfer, Supplier &amp; PO<br />
              • <strong>Kasir / Barista / Runner</strong>: POS, Order, Absensi, Shift, Checklist &amp; Timbang Stok
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Firebase UID Staff *</label>
              <input
                type="text"
                required
                value={newStaffUid}
                onChange={(e) => setNewStaffUid(e.target.value)}
                placeholder="Masukkan UID dari halaman login staff..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Nama *</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Bima (Barista)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Area Tugas</label>
                <input
                  type="text"
                  maxLength={60}
                  value={newStaffArea}
                  onChange={(e) => setNewStaffArea(e.target.value)}
                  placeholder="Bar Espresso / Kasir"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Email Google *</label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  placeholder="tim@gmail.com"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Role RBAC</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                >
                  <option value="barista">Barista Lapangan</option>
                  <option value="kasir">Kasir / Frontliner</option>
                  <option value="runner">Runner / Kitchen</option>
                  <option value="warehouse">Warehouse / Gudang</option>
                  <option value="admin">Admin / Finance</option>
                  <option value="manager">Store Manager</option>
                  <option value="owner">Co-Owner</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
            >
              Simpan Akses RBAC
            </button>
          </form>
        )}
      </div>

      {onChangePassword && (
        <form
          onSubmit={(e) => void handlePasswordSubmit(e)}
          className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
            <div>
              <h2 className="font-bold text-base m-0 flex items-center gap-2 text-[#14261C]">
                <KeyRound className="w-4 h-4 text-[#EA580C]" />
                Ganti Password Akun Back Office
              </h2>
              <p className="text-xs text-neutral-500 m-0 mt-0.5">
                Perbarui password login portal{activeStaffEmail ? ` untuk ${activeStaffEmail}` : ''}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Sembunyikan' : 'Tampilkan'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Password Saat Ini *</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Password lama"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password Baru (min. 8) *</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Buat password baru"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ulangi Password Baru *</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Konfirmasi password baru"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>
          </div>

          {pwError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {pwError}
            </div>
          )}
          {pwSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {pwSuccess}
            </div>
          )}

          <button
            type="submit"
            disabled={pwBusy}
            className="px-5 py-2.5 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {pwBusy ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>
        </form>
      )}

      {resetTarget && onResetStaffPassword && (
        <div
          className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setResetTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setResetErr(null);
              if (resetPw.length < 8) {
                setResetErr('Password baru minimal 8 karakter.');
                return;
              }
              setResetBusy(true);
              try {
                await onResetStaffPassword(resetTarget, resetPw);
                setResetTarget(null);
                setResetPw('');
              } catch (err) {
                setResetErr(err instanceof Error ? err.message : 'Gagal mereset password.');
              } finally {
                setResetBusy(false);
              }
            }}
            className="bg-white rounded-2xl border border-neutral-200 max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="font-bold text-sm text-[#14261C] m-0">Reset Password Akun</h3>
              <p className="text-xs text-neutral-500 m-0 mt-1">
                {resetTarget.name} · <span className="font-mono">{resetTarget.email}</span>
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password Baru (min. 8 karakter)</label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                placeholder="Masukkan password baru"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>
            {resetErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {resetErr}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {resetBusy ? 'Mereset...' : 'Reset Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
