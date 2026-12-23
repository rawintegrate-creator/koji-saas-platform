import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CLEANING_AREAS,
  CleaningAreaId,
  JobdeskShiftType,
  JobdeskSubmission,
  JobdeskTaskTemplate,
  OutletIssue,
  OutletIssueSeverity,
  OutletIssueStatus,
  StaffRole,
  VerificationStatus,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import {
  createServerIssue,
  saveBackofficeCollection,
  submitServerChecklist,
  updateServerIssue,
  uploadAttendancePhoto,
  verifyServerChecklist,
} from '../../services/backofficeStoreService';

interface ChecklistJobdeskTabProps {
  staffName: string;
  staffRole: StaffRole;
  isManagerOrOwner: boolean;
  templates: JobdeskTaskTemplate[];
  submissions: JobdeskSubmission[];
  issues: OutletIssue[];
  resolveBearer: () => Promise<string | null>;
  onTemplatesChange: (next: JobdeskTaskTemplate[]) => void;
  onSubmissionAdded: (sub: JobdeskSubmission) => void;
  onSubmissionUpdated: (sub: JobdeskSubmission) => void;
  onIssueAdded: (issue: OutletIssue) => void;
  onIssueUpdated: (issue: OutletIssue) => void;
  onToast: (msg: string) => void;
}

const SHIFT_LABELS: Record<JobdeskShiftType, string> = {
  opening: 'Opening (Buka Outlet)',
  mid: 'Mid-Shift (Serah Terima)',
  closing: 'Closing (Tutup Outlet)',
};

const ROLE_OPTIONS: { id: StaffRole; label: string }[] = [
  { id: 'barista', label: 'Barista' },
  { id: 'kasir', label: 'Kasir' },
  { id: 'runner', label: 'Runner / Kebersihan' },
  { id: 'manager', label: 'Manager' },
];

const VERIFY_BADGE: Record<VerificationStatus, { label: string; cls: string }> = {
  pending: { label: 'Menunggu Cek', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  verified: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  redo: { label: 'Ulang', cls: 'bg-red-50 text-red-800 border-red-200' },
};

const ISSUE_STATUS_META: Record<OutletIssueStatus, { label: string; cls: string }> = {
  open: { label: 'Baru', cls: 'bg-red-50 text-red-800 border-red-200' },
  in_progress: { label: 'Diproses', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  resolved: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function areaLabel(areaId: string): string {
  return CLEANING_AREAS.find((a) => a.id === areaId)?.label || areaId;
}

function compressFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1080 / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || 640) * scale));
      canvas.height = Math.max(1, Math.round((img.height || 480) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Gagal memproses gambar.'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Format gambar tidak valid.'));
    };
    img.src = url;
  });
}

export function ChecklistJobdeskTab({
  staffName,
  staffRole,
  isManagerOrOwner,
  templates,
  submissions,
  issues,
  resolveBearer,
  onTemplatesChange,
  onSubmissionAdded,
  onSubmissionUpdated,
  onIssueAdded,
  onIssueUpdated,
  onToast,
}: ChecklistJobdeskTabProps) {
  const [subTab, setSubTab] = useState<'today' | 'history' | 'manage' | 'issues'>('today');
  const [shiftType, setShiftType] = useState<JobdeskShiftType>('opening');
  const defaultRole: StaffRole =
    staffRole === 'owner' ? 'barista' : staffRole;
  const [selectedRole, setSelectedRole] = useState<StaffRole>(defaultRole);

  const [itemState, setItemState] = useState<
    Record<string, { checked: boolean; note: string; photoDataUrl?: string }>
  >({});
  const [submitNote, setSubmitNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Template management form (Owner/Manager)
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplRole, setNewTplRole] = useState<StaffRole>('barista');
  const [newTplShift, setNewTplShift] = useState<JobdeskShiftType>('opening');
  const [newTplArea, setNewTplArea] = useState<CleaningAreaId>('bar');
  const [newTplPhoto, setNewTplPhoto] = useState(false);
  const [tplBusy, setTplBusy] = useState(false);

  // Issue form
  const [issueTitle, setIssueTitle] = useState('');
  const [issueArea, setIssueArea] = useState<CleaningAreaId>('bar');
  const [issueSeverity, setIssueSeverity] = useState<OutletIssueSeverity>('medium');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePhoto, setIssuePhoto] = useState<string | null>(null);
  const [issueBusy, setIssueBusy] = useState(false);

  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  const todayKey = getTodayDateKey();

  const activeTasks = useMemo(() => {
    return templates
      .filter((t) => t.active !== false && t.shiftType === shiftType && t.role === selectedRole)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [templates, shiftType, selectedRole]);

  const checkedCount = activeTasks.filter((t) => itemState[t.id]?.checked).length;
  const completionPct = activeTasks.length > 0 ? Math.round((checkedCount / activeTasks.length) * 100) : 0;

  const missingPhotoTasks = activeTasks.filter(
    (t) => itemState[t.id]?.checked && t.requiresPhoto && !itemState[t.id]?.photoDataUrl
  );

  const openIssuesCount = issues.filter((i) => i.status !== 'resolved').length;
  const pendingReviewCount = submissions.filter((s) => (s.verificationStatus || 'pending') === 'pending').length;

  const handleSubmitChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTasks.length === 0 || submitting) return;
    if (missingPhotoTasks.length > 0) {
      onToast(
        `Tugas bertanda wajib foto belum dilampirkan buktinya (${missingPhotoTasks.length} tugas).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const bearer = await resolveBearer();
      const items = [];
      for (const task of activeTasks) {
        const st = itemState[task.id] || { checked: false, note: '' };
        let photoUrl = '';
        if (st.photoDataUrl) {
          photoUrl = await uploadAttendancePhoto(st.photoDataUrl, 'checklist', bearer);
        }
        items.push({
          templateId: task.id,
          title: task.title,
          areaId: task.areaId,
          checked: Boolean(st.checked),
          note: st.note.trim().slice(0, 200),
          photoUrl,
        });
      }

      const saved = await submitServerChecklist(
        {
          dateKey: todayKey,
          shiftType,
          targetRole: selectedRole,
          notes: submitNote.trim().slice(0, 400),
          items,
        },
        bearer
      );
      onSubmissionAdded(saved as unknown as JobdeskSubmission);
      setItemState({});
      setSubmitNote('');
      onToast(`Checklist ${SHIFT_LABELS[shiftType]} (${checkedCount}/${activeTasks.length}) tersimpan!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim checklist jobdesk.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmission = async (sub: JobdeskSubmission, status: 'verified' | 'redo') => {
    try {
      const bearer = await resolveBearer();
      const updated = await verifyServerChecklist(sub.id, status, '', bearer);
      onSubmissionUpdated(updated as unknown as JobdeskSubmission);
      onToast(status === 'verified' ? `Checklist ${sub.staffName} disetujui.` : `Checklist ${sub.staffName} diminta ulang.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memverifikasi checklist.');
    }
  };

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner || newTplTitle.trim().length < 3 || tplBusy) return;
    setTplBusy(true);
    try {
      const next: JobdeskTaskTemplate[] = [
        ...templates,
        {
          id: `tpl-${Date.now().toString(36)}`,
          role: newTplRole,
          shiftType: newTplShift,
          areaId: newTplArea,
          title: newTplTitle.trim(),
          requiresPhoto: newTplPhoto,
          required: true,
          active: true,
          sortOrder: templates.length + 1,
        },
      ];
      const bearer = await resolveBearer();
      await saveBackofficeCollection('jobdeskTemplates', next, bearer);
      onTemplatesChange(next);
      setNewTplTitle('');
      setNewTplPhoto(false);
      onToast('Tugas jobdesk baru ditambahkan.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan template jobdesk.');
    } finally {
      setTplBusy(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!isManagerOrOwner) return;
    try {
      const next = templates.filter((t) => t.id !== id);
      const bearer = await resolveBearer();
      await saveBackofficeCollection('jobdeskTemplates', next, bearer);
      onTemplatesChange(next);
      onToast('Tugas dihapus dari template.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus tugas.');
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (issueTitle.trim().length < 3 || issueBusy) return;
    setIssueBusy(true);
    try {
      const bearer = await resolveBearer();
      let photoUrl = '';
      if (issuePhoto) {
        photoUrl = await uploadAttendancePhoto(issuePhoto, 'issue', bearer);
      }
      const created = await createServerIssue(
        {
          title: issueTitle.trim(),
          areaId: issueArea,
          severity: issueSeverity,
          description: issueDesc.trim(),
          photoUrl,
        },
        bearer
      );
      onIssueAdded(created as unknown as OutletIssue);
      setIssueTitle('');
      setIssueDesc('');
      setIssuePhoto(null);
      onToast('Laporan kendala berhasil disimpan.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal melaporkan kendala.');
    } finally {
      setIssueBusy(false);
    }
  };

  const handleUpdateIssueStatus = async (issue: OutletIssue, status: OutletIssueStatus) => {
    if (!isManagerOrOwner) return;
    try {
      const bearer = await resolveBearer();
      const updated = await updateServerIssue(issue.id, { status }, bearer);
      onIssueUpdated(updated as unknown as OutletIssue);
      onToast(`Status kendala "${issue.title}" diperbarui ke ${ISSUE_STATUS_META[status].label}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui status kendala.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="cc-subtabs" role="tablist">
          <button
            type="button"
            onClick={() => setSubTab('today')}
            className={`cc-subtab ${subTab === 'today' ? 'is-active' : ''}`}
          >
            Checklist Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`cc-subtab ${subTab === 'history' ? 'is-active' : ''}`}
          >
            Riwayat &amp; Skor
            {pendingReviewCount > 0 && (
              <span className="cc-subtab-count">{pendingReviewCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('issues')}
            className={`cc-subtab ${subTab === 'issues' ? 'is-active' : ''}`}
          >
            Kendala &amp; Maintenance
            {openIssuesCount > 0 && (
              <span className="cc-subtab-count">{openIssuesCount}</span>
            )}
          </button>
          {isManagerOrOwner && (
            <button
              type="button"
              onClick={() => setSubTab('manage')}
              className={`cc-subtab ${subTab === 'manage' ? 'is-active' : ''}`}
            >
              Atur Template SOP
            </button>
          )}
        </div>
      </div>

      {/* 1. CHECKLIST HARI INI */}
      {subTab === 'today' && (
        <form onSubmit={handleSubmitChecklist} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
            <div>
              <h2 className="font-bold text-base m-0 text-[#14261C] inline-flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#EA580C]" />
                Checklist Jobdesk Tim ({todayKey})
              </h2>
              <p className="text-xs text-neutral-500 m-0 mt-0.5">
                Pelaksana: <strong>{staffName}</strong> · Lengkapi tugas &amp; foto bukti sesuai shift.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={shiftType}
                onChange={(e) => setShiftType(e.target.value as JobdeskShiftType)}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold"
              >
                <option value="opening">Opening</option>
                <option value="mid">Mid-Shift</option>
                <option value="closing">Closing</option>
              </select>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as StaffRole)}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#14261C]">
                Progress {SHIFT_LABELS[shiftType]}
              </span>
              <span className="font-mono font-bold text-[#EA580C]">
                {checkedCount} / {activeTasks.length} ({completionPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-neutral-100 overflow-hidden">
              <div
                className="h-full bg-[#14261C] transition-all duration-200"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          {activeTasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-xl">
              Belum ada tugas checklist untuk shift &amp; role ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeTasks.map((task) => {
                const st = itemState[task.id] || { checked: false, note: '' };
                return (
                  <div
                    key={task.id}
                    className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                      st.checked ? 'bg-emerald-50/50 border-emerald-200' : 'bg-[#F7F6F2]/60 border-neutral-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={st.checked}
                        onChange={(e) =>
                          setItemState((prev) => ({
                            ...prev,
                            [task.id]: { ...st, checked: e.target.checked },
                          }))
                        }
                        className="mt-0.5 w-4 h-4 accent-[#14261C] cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm font-medium ${st.checked ? 'line-through text-neutral-500' : 'text-[#14261C]'}`}>
                          {task.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-white border border-neutral-200 text-neutral-600">
                            {areaLabel(task.areaId)}
                          </span>
                          {task.requiresPhoto && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                              Wajib Foto Bukti
                            </span>
                          )}
                        </div>
                      </div>
                      <label className="shrink-0 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
                        {st.photoDataUrl ? 'Ganti' : 'Foto'}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const url = await compressFile(f);
                              setItemState((prev) => ({
                                ...prev,
                                [task.id]: { ...st, photoDataUrl: url },
                              }));
                            } catch {
                              onToast('Gagal membaca foto bukti.');
                            }
                          }}
                        />
                      </label>
                    </div>

                    {st.photoDataUrl && (
                      <div className="relative w-32 h-20 ml-7">
                        <img src={st.photoDataUrl} alt={task.title} className="w-full h-full object-cover rounded-lg border border-neutral-200" />
                        <button
                          type="button"
                          onClick={() =>
                            setItemState((prev) => ({
                              ...prev,
                              [task.id]: { ...st, photoDataUrl: undefined },
                            }))
                          }
                          className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-black text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={160}
                      value={st.note}
                      onChange={(e) =>
                        setItemState((prev) => ({
                          ...prev,
                          [task.id]: { ...st, note: e.target.value },
                        }))
                      }
                      placeholder="Catatan singkat tugas (opsional)..."
                      className="ml-7 w-[calc(100%-1.75rem)] px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Catatan Shift / Evaluasi Singkat</label>
            <textarea
              rows={2}
              maxLength={400}
              value={submitNote}
              onChange={(e) => setSubmitNote(e.target.value)}
              placeholder="Contoh: Semua area bersih tepat waktu, grinder sudah dikalibrasi ulang..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || activeTasks.length === 0}
            className="px-5 py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Mengirim Checklist...' : `Kirim Checklist ${SHIFT_LABELS[shiftType]} (${completionPct}%)`}
          </button>
        </form>
      )}

      {/* 2. RIWAYAT & SKOR */}
      {subTab === 'history' && (
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm m-0 text-[#14261C]">
              Riwayat &amp; Kepatuhan Checklist Tim ({submissions.length})
            </h2>
            {submissions.length > 0 && (
              <div className="text-xs font-mono font-bold text-emerald-700">
                Rata-rata:{' '}
                {Math.round(
                  submissions.reduce((sum, s) => sum + (s.completionRate || 0), 0) / submissions.length
                )}
                % selesai
              </div>
            )}
          </div>
          {submissions.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500">
              Belum ada checklist jobdesk yang dikirim.
            </div>
          ) : (
            <div className="divide-y divide-neutral-200">
              {submissions.map((sub) => {
                const badge = VERIFY_BADGE[sub.verificationStatus || 'pending'];
                return (
                  <div key={sub.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#14261C]">{sub.staffName}</span>
                          <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[#14261C] text-[#F7F6F2]">
                            {sub.shiftType} · {sub.targetRole}
                          </span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                          {formatKojiDateTime(sub.createdAt)} · {sub.checkedCount}/{sub.totalCount} tugas ({sub.completionRate}%)
                        </div>
                        {sub.notes && <div className="text-xs text-neutral-700 mt-1">{sub.notes}</div>}
                      </div>
                      {isManagerOrOwner && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleVerifySubmission(sub, 'verified')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifySubmission(sub, 'redo')}
                            className="px-2.5 py-1 rounded-lg border border-red-300 bg-red-50 text-red-800 text-[11px] font-semibold cursor-pointer"
                          >
                            Ulang
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sub.items.map((it, idx) => (
                        <span
                          key={`${it.templateId}-${idx}`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                            it.checked
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-neutral-50 border-neutral-200 text-neutral-500'
                          }`}
                        >
                          {it.checked && <CheckCircle2 className="w-3 h-3" />}
                          {it.title.slice(0, 32)}
                          {it.photoUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewPhotoUrl(it.photoUrl || null)}
                              className="underline text-[#EA580C] ml-1 cursor-pointer bg-transparent border-0 p-0 text-[10px] font-bold"
                            >
                              Foto
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. KENDALA & MAINTENANCE */}
      {subTab === 'issues' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#EA580C]" />
              Log Kendala &amp; Kerusakan Alat ({issues.length})
            </div>
            {issues.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                Belum ada laporan kendala alat atau fasilitas.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {issues.map((iss) => {
                  const stMeta = ISSUE_STATUS_META[iss.status] || ISSUE_STATUS_META.open;
                  return (
                    <div key={iss.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {iss.photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoUrl(iss.photoUrl || null)}
                            className="w-14 h-14 rounded-lg overflow-hidden border border-neutral-200 shrink-0 cursor-pointer"
                          >
                            <img src={iss.photoUrl} alt={iss.title} className="w-full h-full object-cover" />
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-[#14261C]">{iss.title}</span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${stMeta.cls}`}>
                              {stMeta.label}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-neutral-500">
                              {areaLabel(iss.areaId)} · {iss.severity}
                            </span>
                          </div>
                          {iss.description && <div className="text-xs text-neutral-600 mt-0.5">{iss.description}</div>}
                          <div className="text-[11px] font-mono text-neutral-400 mt-0.5">
                            Oleh {iss.reportedBy} · {formatKojiDateTime(iss.createdAt)}
                          </div>
                        </div>
                      </div>
                      {isManagerOrOwner && (
                        <select
                          value={iss.status}
                          onChange={(e) => handleUpdateIssueStatus(iss, e.target.value as OutletIssueStatus)}
                          className="px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
                        >
                          <option value="open">Baru</option>
                          <option value="in_progress">Diproses</option>
                          <option value="resolved">Selesai</option>
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form onSubmit={handleCreateIssue} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm m-0 text-[#14261C] inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#EA580C]" /> Laporkan Kendala Baru
            </h3>
            <input
              type="text"
              required
              maxLength={120}
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              placeholder="Contoh: Keran wastafel bar bocor"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={issueArea}
                onChange={(e) => setIssueArea(e.target.value as CleaningAreaId)}
                className="w-full px-2 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                {CLEANING_AREAS.map((a) => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
              </select>
              <select
                value={issueSeverity}
                onChange={(e) => setIssueSeverity(e.target.value as OutletIssueSeverity)}
                className="w-full px-2 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                <option value="low">Rendah</option>
                <option value="medium">Sedang</option>
                <option value="high">Mendesak</option>
              </select>
            </div>
            <textarea
              rows={3}
              maxLength={400}
              value={issueDesc}
              onChange={(e) => setIssueDesc(e.target.value)}
              placeholder="Keterangan lokasi & kondisi..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-xs font-semibold cursor-pointer">
              <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
              {issuePhoto ? 'Ganti Foto' : 'Foto Bukti (Opsional)'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setIssuePhoto(await compressFile(f));
                  } catch {
                    onToast('Gagal membaca foto.');
                  }
                }}
              />
            </label>
            <button
              type="submit"
              disabled={issueBusy || issueTitle.trim().length < 3}
              className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {issueBusy ? 'Menyimpan...' : 'Kirim Laporan Kendala'}
            </button>
          </form>
        </div>
      )}

      {/* 4. ATUR TEMPLATE SOP (Owner/Manager) */}
      {subTab === 'manage' && isManagerOrOwner && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 font-bold text-sm text-[#14261C]">
              Daftar Template SOP Jobdesk ({templates.length})
            </div>
            <div className="divide-y divide-neutral-200 max-h-[540px] overflow-y-auto">
              {templates.map((t) => (
                <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14261C]">{t.title}</div>
                    <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                      {t.role.toUpperCase()} · {t.shiftType.toUpperCase()} · {areaLabel(t.areaId)}
                      {t.requiresPhoto ? ' · Wajib Foto' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(t.id)}
                    className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                    aria-label="Hapus template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddTemplate} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm m-0 text-[#14261C] inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#EA580C]" /> Tambah Tugas SOP
            </h3>
            <input
              type="text"
              required
              maxLength={180}
              value={newTplTitle}
              onChange={(e) => setNewTplTitle(e.target.value)}
              placeholder="Contoh: Siram tanaman area garden depan"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newTplRole}
                onChange={(e) => setNewTplRole(e.target.value as StaffRole)}
                className="w-full px-2 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
              <select
                value={newTplShift}
                onChange={(e) => setNewTplShift(e.target.value as JobdeskShiftType)}
                className="w-full px-2 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                <option value="opening">Opening</option>
                <option value="mid">Mid-Shift</option>
                <option value="closing">Closing</option>
              </select>
            </div>
            <select
              value={newTplArea}
              onChange={(e) => setNewTplArea(e.target.value as CleaningAreaId)}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
            >
              {CLEANING_AREAS.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newTplPhoto}
                onChange={(e) => setNewTplPhoto(e.target.checked)}
                className="accent-[#14261C]"
              />
              Wajib lampirkan foto bukti
            </label>
            <button
              type="submit"
              disabled={tplBusy || newTplTitle.trim().length < 3}
              className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {tplBusy ? 'Menyimpan...' : 'Tambahkan ke SOP'}
            </button>
          </form>
        </div>
      )}

      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div className="relative max-w-xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute -top-3 -right-3 p-1.5 rounded-full bg-white text-[#14261C] shadow cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={previewPhotoUrl} alt="Bukti Foto" className="w-full max-h-[80vh] object-contain rounded-xl bg-black" />
          </div>
        </div>
      )}
    </div>
  );
}
