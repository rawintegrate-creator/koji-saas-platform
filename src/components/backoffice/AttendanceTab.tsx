import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  AttendanceCleaningPhoto,
  AttendanceRecord,
  AttendanceType,
  CLEANING_AREAS,
  CleaningAreaId,
  CleaningSession,
  StaffRole,
  StoreConfig,
  VerificationStatus,
  calculateDistanceMeters,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import { STORE_INFO } from '../../data/kojiData';
import { db } from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';
import {
  createServerIssue,
  submitServerAttendance,
  uploadAttendancePhoto,
  verifyServerAttendance,
} from '../../services/backofficeStoreService';
import { exportCsvSafely, type ErpShiftSchedule } from '../../services/erpService';

interface AttendanceTabProps {
  userUid: string;
  staffEmail: string;
  staffName: string;
  staffRole: StaffRole;
  isManagerOrOwner: boolean;
  storeConfig: StoreConfig;
  attendanceRecords: AttendanceRecord[];
  shifts?: ErpShiftSchedule[];
  useServerOps?: boolean;
  resolveBearer?: () => Promise<string | null>;
  onRecordAdded?: (rec: AttendanceRecord) => void;
  onRecordUpdated?: (rec: AttendanceRecord) => void;
  onIssueCreated?: (issue: Record<string, unknown>) => void;
  onOpenChecklists?: () => void;
  onToast: (msg: string) => void;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function compressImageFile(file: File, maxDim = 1080, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || 640) * scale));
      const h = Math.max(1, Math.round((img.height || 480) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Format gambar tidak valid.'));
    };
    img.src = url;
  });
}

const VERIFY_BADGE: Record<VerificationStatus, { label: string; cls: string }> = {
  pending: { label: 'Menunggu Cek', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  verified: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  redo: { label: 'Ulang Foto', cls: 'bg-red-50 text-red-800 border-red-200' },
};

export function AttendanceTab({
  userUid,
  staffEmail,
  staffName,
  staffRole,
  isManagerOrOwner,
  storeConfig,
  attendanceRecords,
  shifts = [],
  useServerOps = true,
  resolveBearer,
  onRecordAdded,
  onRecordUpdated,
  onIssueCreated,
  onOpenChecklists,
  onToast,
}: AttendanceTabProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const [cleaningDrafts, setCleaningDrafts] = useState<
    Record<string, { dataUrl: string; note: string }>
  >({});
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [attType, setAttType] = useState<AttendanceType>('clock_in');
  const [notes, setNotes] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [historyFilter, setHistoryFilter] = useState<'all' | 'today' | 'masuk' | 'pulang' | VerificationStatus>('all');
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Quick issue report modal
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueArea, setIssueArea] = useState<CleaningAreaId>('bar');
  const [issueSeverity, setIssueSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [issueDesc, setIssueDesc] = useState('');
  const [issuePhoto, setIssuePhoto] = useState<string | null>(null);
  const [issueBusy, setIssueBusy] = useState(false);

  const storeLat = storeConfig.storeLat ?? STORE_INFO.lat;
  const storeLng = storeConfig.storeLng ?? STORE_INFO.lng;
  const radiusMeters = storeConfig.attendanceRadiusMeters ?? 150;

  const distanceMeters = useMemo(() => {
    if (!coords) return null;
    return calculateDistanceMeters(coords.lat, coords.lng, storeLat, storeLng);
  }, [coords, storeLat, storeLng]);

  const withinRadius = distanceMeters !== null && distanceMeters <= radiusMeters;
  const todayKey = getTodayDateKey();

  const myTodayRecords = useMemo(
    () => attendanceRecords.filter((r) => r.staffUid === userUid && r.dateKey === todayKey),
    [attendanceRecords, userUid, todayKey]
  );

  const activeSession: CleaningSession = attType === 'clock_out' ? 'pulang' : 'masuk';

  const todaySessionCoverage = useMemo(() => {
    type CovInfo = {
      photoUrl: string;
      staffName: string;
      status: VerificationStatus;
      note?: string;
      createdAt?: unknown;
    };
    const masuk = new Map<string, CovInfo>();
    const pulang = new Map<string, CovInfo>();
    for (const rec of attendanceRecords) {
      if (rec.dateKey !== todayKey) continue;
      for (const cp of rec.cleaningPhotos || []) {
        const s: CleaningSession = cp.session || (rec.type === 'clock_out' ? 'pulang' : 'masuk');
        const target = s === 'pulang' ? pulang : masuk;
        if (!target.has(cp.areaId)) {
          target.set(cp.areaId, {
            photoUrl: cp.photoUrl,
            staffName: rec.staffName,
            status: rec.verificationStatus || 'pending',
            note: cp.note,
            createdAt: rec.createdAt,
          });
        }
      }
    }
    return { masuk, pulang };
  }, [attendanceRecords, todayKey]);

  const activeSessionMap = activeSession === 'pulang' ? todaySessionCoverage.pulang : todaySessionCoverage.masuk;

  const requiredAreas = useMemo(
    () =>
      CLEANING_AREAS.filter((a) =>
        activeSession === 'pulang' ? a.requiredClosing : a.requiredOpening
      ),
    [activeSession]
  );
  const missingRequiredAreas = useMemo(
    () =>
      requiredAreas.filter(
        (a) => !cleaningDrafts[a.id]?.dataUrl && !activeSessionMap.has(a.id)
      ),
    [requiredAreas, cleaningDrafts, activeSessionMap]
  );

  const todayShiftStatus = useMemo(() => {
    const todayShifts = shifts.filter((s) => s.dateKey === todayKey && s.shiftType !== 'off');
    return todayShifts.map((s) => {
      const sKey = s.staffName.trim().toLowerCase();
      const recs = attendanceRecords.filter(
        (r) => r.dateKey === todayKey && r.staffName.trim().toLowerCase() === sKey
      );
      const clockIns = recs.filter((r) => r.type === 'clock_in');
      const clockOuts = recs.filter((r) => r.type === 'clock_out');
      let state: 'belum' | 'tepat' | 'telat' | 'selesai' = 'belum';
      if (clockIns.length > 0 && clockOuts.length > 0) {
        state = 'selesai';
      } else if (clockIns.length > 0) {
        const [hh, mm] = String(s.startTime || '08:00').split(':').map(Number);
        const startMin = (Number.isFinite(hh) ? hh : 8) * 60 + (Number.isFinite(mm) ? mm : 0);
        const rawTs = clockIns[clockIns.length - 1].createdAt;
        const ms =
          typeof rawTs === 'number'
            ? rawTs
            : typeof rawTs === 'string'
            ? Date.parse(rawTs)
            : rawTs && typeof rawTs === 'object' && 'seconds' in (rawTs as Record<string, unknown>)
            ? Number((rawTs as { seconds?: number }).seconds) * 1000
            : NaN;
        if (Number.isFinite(ms)) {
          const dt = new Date(ms);
          state = dt.getHours() * 60 + dt.getMinutes() > startMin + 10 ? 'telat' : 'tepat';
        } else {
          state = 'tepat';
        }
      }
      return { shift: s, state };
    });
  }, [shifts, attendanceRecords, todayKey]);

  const filteredRecords = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return attendanceRecords.filter((r) => {
      if (historyDateFilter && r.dateKey !== historyDateFilter) return false;
      if (q && !r.staffName.toLowerCase().includes(q) && !String(r.staffRole || '').toLowerCase().includes(q)) return false;
      if (historyFilter === 'today') return r.dateKey === todayKey;
      if (historyFilter === 'masuk') return r.type === 'clock_in';
      if (historyFilter === 'pulang') return r.type === 'clock_out';
      if (historyFilter === 'pending' || historyFilter === 'verified' || historyFilter === 'redo') {
        return (r.verificationStatus || 'pending') === historyFilter;
      }
      return true;
    });
  }, [attendanceRecords, historyFilter, historyDateFilter, historySearch, todayKey]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera langsung. Gunakan tombol Upload Selfie.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Izin kamera ditolak atau tidak tersedia. Gunakan Upload Foto Selfie.');
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const targetW = Math.min(640, vw);
    const targetH = Math.round((vh / vw) * targetW);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, targetW, targetH);
    setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.8));
    stopCamera();
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.8);
      setPhotoDataUrl(compressed);
      stopCamera();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membaca foto selfie.');
    }
  };

  const handleCleaningFile = async (areaId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1080, 0.8);
      setCleaningDrafts((prev) => ({
        ...prev,
        [areaId]: { dataUrl: compressed, note: prev[areaId]?.note || '' },
      }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses foto area.');
    }
  };

  const fetchGpsLocation = () => {
    setGpsStatus('loading');
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Browser tidak mendukung Geolocation.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('ready');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(err.message || 'Gagal membaca lokasi GPS. Pastikan izin lokasi diaktifkan.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoDataUrl || !coords || distanceMeters === null || !withinRadius || submitting) return;

    if (missingRequiredAreas.length > 0) {
      onToast(
        `Unggah foto kebersihan area wajib untuk Sesi ${activeSession === 'pulang' ? 'Pulang (Closing)' : 'Masuk (Opening)'}: ${missingRequiredAreas
          .map((a) => a.label)
          .join(', ')}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const bearer = resolveBearer ? await resolveBearer() : null;

      if (useServerOps) {
        const selfieUrl = await uploadAttendancePhoto(photoDataUrl, 'selfie', bearer);
        const cleaningPhotos: AttendanceCleaningPhoto[] = [];
        for (const area of CLEANING_AREAS) {
          const draft = cleaningDrafts[area.id];
          if (!draft?.dataUrl) continue;
          const uploadedUrl = await uploadAttendancePhoto(draft.dataUrl, 'cleaning', bearer);
          cleaningPhotos.push({
            areaId: area.id,
            areaLabel: area.label,
            session: activeSession,
            photoUrl: uploadedUrl,
            note: draft.note.trim().slice(0, 200),
            capturedAt: Date.now(),
          });
        }

        const saved = await submitServerAttendance(
          {
            type: attType,
            photoUrl: selfieUrl,
            lat: coords.lat,
            lng: coords.lng,
            distanceMeters,
            withinRadius,
            dateKey: todayKey,
            notes: notes.trim().slice(0, 300),
            handoverNote: handoverNote.trim().slice(0, 400),
            cleaningPhotos,
          },
          bearer
        );
        onRecordAdded?.(saved as unknown as AttendanceRecord);
      } else {
        const recId = `att-${todayKey}-${userUid.slice(0, 8)}-${Date.now().toString(36)}`;
        const cleaningPhotos: AttendanceCleaningPhoto[] = [];
        for (const area of CLEANING_AREAS) {
          const draft = cleaningDrafts[area.id];
          if (!draft?.dataUrl) continue;
          let finalUrl = draft.dataUrl;
          try {
            finalUrl = await uploadAttendancePhoto(draft.dataUrl, 'cleaning', bearer);
          } catch {
            // fallback keeps compact image if server upload unreachable
          }
          cleaningPhotos.push({
            areaId: area.id,
            areaLabel: area.label,
            session: activeSession,
            photoUrl: finalUrl,
            note: draft.note.trim().slice(0, 200),
            capturedAt: Date.now(),
          });
        }
        await setDoc(doc(db, 'attendance', recId), {
          id: recId,
          staffUid: userUid,
          staffEmail: staffEmail.slice(0, 120),
          staffName: (staffName || staffEmail).slice(0, 80),
          staffRole,
          type: attType,
          photoUrl: photoDataUrl,
          lat: coords.lat,
          lng: coords.lng,
          distanceMeters,
          withinRadius,
          dateKey: todayKey,
          notes: notes.trim().slice(0, 200),
          handoverNote: handoverNote.trim().slice(0, 400),
          cleaningPhotos,
          verificationStatus: 'pending',
          createdAt: serverTimestamp(),
        });
      }

      setPhotoDataUrl(null);
      setCleaningDrafts({});
      setNotes('');
      setHandoverNote('');
      onToast(
        `${attType === 'clock_in' ? 'Absen Masuk (Sesi 1) + Foto Area' : 'Absen Pulang (Sesi 2) + Foto Area'} tercatat (${distanceMeters}m dari outlet)!`
      );
    } catch (err) {
      console.error('attendance create failed', err);
      onToast(
        err instanceof Error
          ? err.message
          : `Gagal menyimpan absensi: ${describeFirestoreFailure(err).message}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRecord = async (record: AttendanceRecord, status: 'verified' | 'redo') => {
    if (!isManagerOrOwner || verifyBusy) return;
    setVerifyBusy(true);
    try {
      const bearer = resolveBearer ? await resolveBearer() : null;
      const updated = await verifyServerAttendance(record.id, status, verifyNote.trim(), bearer);
      const next = updated as unknown as AttendanceRecord;
      onRecordUpdated?.(next);
      setPreviewRecord(next);
      setVerifyNote('');
      onToast(
        status === 'verified'
          ? `Bukti absensi & kebersihan ${record.staffName} disetujui.`
          : `Permintaan foto ulang dikirim untuk ${record.staffName}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui status verifikasi.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleQuickIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (issueTitle.trim().length < 3 || issueBusy) return;
    setIssueBusy(true);
    try {
      const bearer = resolveBearer ? await resolveBearer() : null;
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
      onIssueCreated?.(created);
      setIssueOpen(false);
      setIssueTitle('');
      setIssueDesc('');
      setIssuePhoto(null);
      onToast('Laporan kendala / kerusakan alat berhasil dikirim ke Manager & Owner.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim laporan kendala.');
    } finally {
      setIssueBusy(false);
    }
  };

  const uploadedDraftCount = Object.values(cleaningDrafts).filter((d) => Boolean(d.dataUrl)).length;
  const masukCoveredCount = CLEANING_AREAS.filter((a) => todaySessionCoverage.masuk.has(a.id)).length;
  const pulangCoveredCount = CLEANING_AREAS.filter((a) => todaySessionCoverage.pulang.has(a.id)).length;

  return (
    <div className="space-y-5">
      {/* Top 2-Session Cleaning Readiness Banner */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
              Foto Kebersihan Area 2 Sesi Hari Ini ({todayKey})
            </div>
            <div className="font-bold text-sm text-[#14261C] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Sesi Masuk:{' '}
                <strong className="text-emerald-700 font-mono">
                  {masukCoveredCount}/{CLEANING_AREAS.length}
                </strong>
              </span>
              <span className="text-neutral-300">|</span>
              <span>
                Sesi Pulang:{' '}
                <strong className="text-[#EA580C] font-mono">
                  {pulangCoveredCount}/{CLEANING_AREAS.length}
                </strong>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#EA580C]" /> Bandingkan Masuk vs Pulang
            </button>
            {onOpenChecklists && (
              <button
                type="button"
                onClick={onOpenChecklists}
                className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5" /> Checklist Jobdesk
              </button>
            )}
            <button
              type="button"
              onClick={() => setIssueOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" /> Lapor Kendala
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {CLEANING_AREAS.map((area) => {
            const covIn = todaySessionCoverage.masuk.get(area.id);
            const covOut = todaySessionCoverage.pulang.get(area.id);
            const completeBoth = Boolean(covIn && covOut);
            return (
              <div
                key={area.id}
                className={`rounded-xl border p-2.5 text-xs space-y-1.5 ${
                  completeBoth
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : covIn || covOut
                    ? 'bg-sky-50/60 border-sky-200'
                    : area.requiredOpening || area.requiredClosing
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-neutral-50 border-neutral-200'
                }`}
              >
                <div className="font-bold text-[#14261C] truncate">{area.label}</div>
                <div className="space-y-1 text-[10px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-neutral-500">Masuk:</span>
                    <span
                      className={`font-semibold truncate ${
                        covIn
                          ? covIn.status === 'redo'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                          : area.requiredOpening
                          ? 'text-amber-700'
                          : 'text-neutral-400'
                      }`}
                    >
                      {covIn ? (covIn.status === 'redo' ? 'Ulang' : `✓ ${covIn.staffName.split(' ')[0]}`) : area.requiredOpening ? 'Wajib' : 'Belum'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-neutral-500">Pulang:</span>
                    <span
                      className={`font-semibold truncate ${
                        covOut
                          ? covOut.status === 'redo'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                          : area.requiredClosing
                          ? 'text-amber-700'
                          : 'text-neutral-400'
                      }`}
                    >
                      {covOut ? (covOut.status === 'redo' ? 'Ulang' : `✓ ${covOut.staffName.split(' ')[0]}`) : area.requiredClosing ? 'Wajib' : 'Belum'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Shift vs Attendance Status Strip */}
      {todayShiftStatus.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-xs text-[#14261C] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
              Jadwal vs Kehadiran Hari Ini ({todayShiftStatus.length} shift aktif)
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <span className="text-emerald-700 font-semibold">
                Hadir: {todayShiftStatus.filter((x) => x.state === 'tepat' || x.state === 'selesai').length}
              </span>
              <span className="text-amber-700 font-semibold">
                Terlambat: {todayShiftStatus.filter((x) => x.state === 'telat').length}
              </span>
              <span className="text-red-700 font-semibold">
                Belum Masuk: {todayShiftStatus.filter((x) => x.state === 'belum').length}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {todayShiftStatus.map(({ shift, state }) => {
              const badge =
                state === 'selesai'
                  ? { label: 'Selesai Shift', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                  : state === 'tepat'
                  ? { label: 'Hadir', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                  : state === 'telat'
                  ? { label: 'Terlambat', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                  : { label: 'Belum Absen', cls: 'bg-red-50 text-red-800 border-red-200' };
              return (
                <div key={shift.id} className="rounded-xl border border-neutral-200 bg-[#F7F6F2]/60 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#14261C] truncate">{shift.staffName}</div>
                    <div className="text-[10px] font-mono text-neutral-500">
                      {shift.shiftType.toUpperCase()} · {shift.startTime}–{shift.endTime}
                    </div>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Attendance + GPS + Selfie + Area Cleaning Proof Form */}
        <form
          onSubmit={handleSubmitAttendance}
          className="lg:col-span-6 bg-white border border-neutral-200 rounded-2xl p-5 space-y-4"
        >
          <div className="border-b border-neutral-200 pb-3">
            <h2 className="font-bold text-base m-0 text-[#14261C]">
              Absensi GPS, Selfie &amp; Bukti Kebersihan Area
            </h2>
            <p className="text-xs text-neutral-500 m-0 mt-0.5">
              Outlet: ({storeLat}, {storeLng}) · Maks. Radius{' '}
              <strong className="font-mono text-[#14261C]">{radiusMeters} meter</strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAttType('clock_in')}
              className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                attType === 'clock_in'
                  ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200'
              }`}
            >
              Sesi 1 · Masuk (Opening)
            </button>
            <button
              type="button"
              onClick={() => setAttType('clock_out')}
              className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                attType === 'clock_out'
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200'
              }`}
            >
              Sesi 2 · Pulang (Closing)
            </button>
          </div>

          {/* Step 1: GPS Location */}
          <div className="rounded-xl border border-neutral-200 bg-[#F7F6F2] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14261C] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#EA580C]" /> 1. Verifikasi Lokasi GPS
              </span>
              <button
                type="button"
                onClick={fetchGpsLocation}
                className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <LocateFixed className={`w-3.5 h-3.5 ${gpsStatus === 'loading' ? 'animate-spin' : ''}`} />
                {gpsStatus === 'loading' ? 'Mencari GPS...' : 'Cek Lokasi Saya'}
              </button>
            </div>
            {coords && distanceMeters !== null && (
              <div
                className={`rounded-lg p-2.5 text-xs border ${
                  withinRadius
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {withinRadius ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Dalam Radius Outlet ({distanceMeters}m / maks {radiusMeters}m) ✓
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4 text-red-600" />
                      Di Luar Radius ({distanceMeters}m dari outlet, batas {radiusMeters}m)
                    </>
                  )}
                </div>
                <div className="text-[11px] font-mono opacity-75 mt-1">
                  Koordinat: {coords.lat}, {coords.lng}
                </div>
              </div>
            )}
            {gpsError && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 p-2 rounded">
                {gpsError}
              </div>
            )}
          </div>

          {/* Step 2: Live Selfie */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14261C] inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#EA580C]" /> 2. Foto Selfie Kehadiran
              </span>
              <div className="flex gap-1.5">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-2.5 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3 h-3" /> Buka Kamera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold cursor-pointer"
                  >
                    Tutup Kamera
                  </button>
                )}
                <label className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" /> Upload Selfie
                  <input type="file" accept="image/*" capture="user" onChange={handlePhotoFile} className="hidden" />
                </label>
              </div>
            </div>
            {cameraActive && (
              <div className="space-y-2">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-52 object-cover rounded-xl bg-black border border-neutral-300" />
                <button type="button" onClick={captureFromVideo} className="w-full py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-bold cursor-pointer">
                  Ambil Foto Selfie Sekarang
                </button>
              </div>
            )}
            {photoDataUrl && !cameraActive && (
              <div className="relative">
                <img src={photoDataUrl} alt="Selfie Absensi" className="w-full h-48 object-cover rounded-xl border border-neutral-300" />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Ulang
                </button>
              </div>
            )}
            {cameraError && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2 rounded">
                {cameraError}
              </div>
            )}
          </div>

          {/* Step 3: Area Cleaning Proof Photos (2 Sessions: Masuk & Pulang) */}
          <div className="rounded-xl border border-neutral-200 bg-[#F7F6F2] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14261C] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
                3. Foto Area — Sesi {activeSession === 'pulang' ? 'Pulang (Closing)' : 'Masuk (Opening)'} ({uploadedDraftCount}/{CLEANING_AREAS.length})
              </span>
              {missingRequiredAreas.length > 0 && (
                <span className="text-[11px] font-semibold text-amber-800">
                  Wajib: {missingRequiredAreas.map((a) => a.label).join(', ')}
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-600 m-0">
              {activeSession === 'pulang'
                ? 'Sesi Pulang wajib membuktikan area sudah dibereskan & rapi sebelum tim meninggalkan outlet.'
                : 'Sesi Masuk wajib membuktikan area sudah bersih & siap sebelum outlet mulai operasional.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CLEANING_AREAS.map((area) => {
                const draft = cleaningDrafts[area.id];
                const alreadyCovered = activeSessionMap.has(area.id);
                const otherSessionCovered =
                  activeSession === 'pulang'
                    ? todaySessionCoverage.masuk.has(area.id)
                    : todaySessionCoverage.pulang.has(area.id);
                const isReq =
                  (activeSession === 'pulang' ? area.requiredClosing : area.requiredOpening) &&
                  !alreadyCovered;
                return (
                  <div
                    key={area.id}
                    className={`rounded-xl border bg-white p-2.5 space-y-2 ${
                      draft?.dataUrl
                        ? 'border-emerald-300'
                        : isReq
                        ? 'border-amber-300'
                        : 'border-neutral-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#14261C] truncate">
                          {area.label}{' '}
                          {isReq && <span className="text-[#EA580C]">*</span>}
                        </div>
                        <div className="text-[11px] text-neutral-500 leading-tight mt-0.5">
                          {area.hint}
                        </div>
                      </div>
                      {alreadyCovered && !draft?.dataUrl ? (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ {activeSession === 'pulang' ? 'Pulang' : 'Masuk'}
                        </span>
                      ) : activeSession === 'pulang' && otherSessionCovered && !draft?.dataUrl ? (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                          Masuk ✓
                        </span>
                      ) : null}
                    </div>

                    {draft?.dataUrl ? (
                      <div className="relative">
                        <img
                          src={draft.dataUrl}
                          alt={area.label}
                          className="w-full h-24 object-cover rounded-lg border border-neutral-200"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCleaningDrafts((prev) => {
                              const next = { ...prev };
                              delete next[area.id];
                              return next;
                            })
                          }
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white cursor-pointer"
                          aria-label={`Hapus foto ${area.label}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-full py-2 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-[11px] font-semibold text-[#14261C] inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
                        Ambil / Upload Foto
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => handleCleaningFile(area.id, e)}
                          className="hidden"
                        />
                      </label>
                    )}

                    {draft?.dataUrl && (
                      <input
                        type="text"
                        maxLength={120}
                        value={draft.note}
                        onChange={(e) =>
                          setCleaningDrafts((prev) => ({
                            ...prev,
                            [area.id]: { ...prev[area.id], note: e.target.value },
                          }))
                        }
                        placeholder="Catatan area (mis. meja & sink sudah dilap)"
                        className="w-full px-2 py-1 rounded border border-neutral-200 text-[11px]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 4: Notes & Shift Handover */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Catatan Shift (Opsional)</label>
              <input
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shift Pagi Bar / Opening..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Catatan Handover / Titipan Shift
              </label>
              <input
                type="text"
                maxLength={300}
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder="Susu tinggal 2 liter, es batu cukup..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={
              !photoDataUrl ||
              !coords ||
              !withinRadius ||
              missingRequiredAreas.length > 0 ||
              submitting
            }
            className="w-full py-3 rounded-xl bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] font-bold text-sm cursor-pointer disabled:opacity-45"
          >
            {submitting
              ? 'Mengunggah Foto & Menyimpan Absensi...'
              : !coords
              ? 'Klik "Cek Lokasi Saya" Terlebih Dahulu'
              : !withinRadius
              ? 'Di Luar Radius Outlet (Absensi Terkunci)'
              : !photoDataUrl
              ? 'Ambil / Upload Foto Selfie Terlebih Dahulu'
              : missingRequiredAreas.length > 0
              ? `Lengkapi Foto Area Wajib Sesi ${activeSession === 'pulang' ? 'Pulang' : 'Masuk'} (${missingRequiredAreas.length})`
              : attType === 'clock_in'
              ? 'Kirim Absen Masuk & Foto Sesi 1 ✓'
              : 'Kirim Absen Pulang & Foto Sesi 2 ✓'}
          </button>
        </form>

        {/* Right: Attendance History & Cleaning Photo Verification */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono uppercase text-neutral-500">
                Kehadiran Anda Hari Ini ({todayKey})
              </div>
              <div className="font-bold text-sm text-[#14261C] mt-0.5">
                {staffName} · <span className="uppercase font-mono text-xs">{staffRole}</span>
              </div>
            </div>
            <div className="flex gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                In: {myTodayRecords.filter((r) => r.type === 'clock_in').length}×
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                Out: {myTodayRecords.filter((r) => r.type === 'clock_out').length}×
              </span>
            </div>
          </div>

          {(() => {
            const todayWithPhotos = attendanceRecords.filter(
              (r) => r.dateKey === todayKey && (r.cleaningPhotos || []).length > 0
            );
            const areasMap = new Map<
              string,
              {
                label: string;
                before?: { url: string; rec: AttendanceRecord };
                after?: { url: string; rec: AttendanceRecord };
              }
            >();
            for (const rec of todayWithPhotos) {
              for (const cp of rec.cleaningPhotos || []) {
                const isMasuk = cp.session === 'masuk' || (!cp.session && rec.type === 'clock_in');
                const key = cp.areaId || cp.areaLabel;
                const entry = areasMap.get(key) || { label: cp.areaLabel || key };
                if (isMasuk && !entry.before) entry.before = { url: cp.photoUrl, rec };
                if (!isMasuk && !entry.after) entry.after = { url: cp.photoUrl, rec };
                areasMap.set(key, entry);
              }
            }
            const comparisons = Array.from(areasMap.entries());
            if (comparisons.length === 0) return null;
            return (
              <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#EA580C]" />
                    Galeri Area Hari Ini (Masuk vs Pulang)
                  </div>
                  <span className="text-[11px] text-neutral-500">{comparisons.length} area</span>
                </div>
                <div className="p-3.5 space-y-3">
                  {comparisons.map(([key, item]) => (
                    <div key={key} className="space-y-1.5">
                      <div className="text-xs font-semibold text-[#14261C]">{item.label}</div>
                      <div className="grid grid-cols-2 gap-2">
                        {([
                          { title: 'Sesi Masuk (Opening)', slot: item.before },
                          { title: 'Sesi Pulang (Closing)', slot: item.after },
                        ] as const).map((col) => (
                          <div key={col.title} className="rounded-xl border border-neutral-200 bg-[#F7F6F2]/60 overflow-hidden">
                            <div className="px-2.5 py-1 text-[10px] font-medium text-neutral-600 flex items-center justify-between border-b border-neutral-200/80">
                              <span>{col.title}</span>
                              {col.slot && (
                                <span className={col.slot.rec.verificationStatus === 'verified' ? 'text-emerald-700 font-semibold' : col.slot.rec.verificationStatus === 'redo' ? 'text-red-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                  {VERIFY_BADGE[col.slot.rec.verificationStatus || 'pending'].label}
                                </span>
                              )}
                            </div>
                            {col.slot ? (
                              <button
                                type="button"
                                onClick={() => setPreviewRecord(col.slot!.rec)}
                                className="block w-full aspect-[16/10] bg-neutral-900 overflow-hidden cursor-pointer"
                              >
                                <img
                                  src={col.slot.url}
                                  alt={`${item.label} ${col.title}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                                />
                              </button>
                            ) : (
                              <div className="aspect-[16/10] flex items-center justify-center text-[11px] text-neutral-400">
                                Belum dikirim
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-neutral-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#EA580C]" />
                  Riwayat Absensi &amp; Bukti Foto ({filteredRecords.length})
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportCsvSafely(
                      `absensi-${historyDateFilter || todayKey}.csv`,
                      ['Tanggal', 'Nama', 'Role', 'Tipe', 'Jarak (m)', 'Dalam Radius', 'Status Verifikasi', 'Jumlah Foto', 'Catatan'],
                      filteredRecords.map((r) => [
                        r.dateKey,
                        r.staffName,
                        r.staffRole,
                        r.type === 'clock_in' ? 'Masuk' : 'Pulang',
                        r.distanceMeters ?? '',
                        r.withinRadius ? 'Ya' : 'Tidak',
                        r.verificationStatus || 'pending',
                        (r.cleaningPhotos || []).length,
                        r.notes || '',
                      ])
                    )
                  }
                  className="px-2.5 py-1 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> CSV
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari nama/role..."
                  className="px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] w-36"
                />
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => setHistoryDateFilter(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-neutral-200 text-[11px]"
                />
                {historyDateFilter && (
                  <button type="button" onClick={() => setHistoryDateFilter('')} className="text-[11px] text-neutral-500 underline cursor-pointer">
                    Reset
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {([
                  ['all', 'Semua'],
                  ['today', 'Hari Ini'],
                  ['masuk', 'Sesi Masuk'],
                  ['pulang', 'Sesi Pulang'],
                  ['pending', 'Menunggu'],
                  ['verified', 'Disetujui'],
                  ['redo', 'Ulang'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHistoryFilter(key)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      historyFilter === key
                        ? 'bg-[#14261C] text-[#F7F6F2]'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                Belum ada catatan absensi yang sesuai filter.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 max-h-[660px] overflow-y-auto">
                {filteredRecords.map((rec) => {
                  const vStatus = rec.verificationStatus || 'pending';
                  const vBadge = VERIFY_BADGE[vStatus] || VERIFY_BADGE.pending;
                  const cPhotos = rec.cleaningPhotos || [];
                  return (
                    <div key={rec.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewRecord(rec);
                              setVerifyNote(rec.verificationNote || '');
                            }}
                            className="w-14 h-14 rounded-xl overflow-hidden border border-neutral-200 shrink-0 cursor-pointer bg-neutral-100"
                            title="Lihat foto selfie & kebersihan"
                          >
                            <img src={rec.photoUrl} alt={rec.staffName} className="w-full h-full object-cover" />
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-xs text-[#14261C]">{rec.staffName}</span>
                              <span
                                className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                                  rec.type === 'clock_in'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {rec.type === 'clock_in' ? 'MASUK' : 'PULANG'}
                              </span>
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${vBadge.cls}`}>
                                {vBadge.label}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                              {formatKojiDateTime(rec.createdAt)} · {rec.distanceMeters}m{' '}
                              {rec.withinRadius ? '✓' : '(Luar radius)'}
                            </div>
                            {rec.notes && <div className="text-[11px] text-neutral-600 mt-0.5">{rec.notes}</div>}
                            {rec.handoverNote && (
                              <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded px-2 py-0.5 mt-1">
                                Handover: {rec.handoverNote}
                              </div>
                            )}
                            {rec.verificationNote && (
                              <div className="text-[11px] text-neutral-700 mt-1">
                                Catatan verifikasi: <strong>{rec.verificationNote}</strong> ({rec.verifiedBy})
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewRecord(rec);
                            setVerifyNote(rec.verificationNote || '');
                          }}
                          className="shrink-0 px-2.5 py-1 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-[11px] font-semibold cursor-pointer"
                        >
                          Detail ({cPhotos.length})
                        </button>
                      </div>

                      {cPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2 pl-[68px]">
                          {cPhotos.map((cp, idx) => (
                            <button
                              key={`${cp.areaId}-${idx}`}
                              type="button"
                              onClick={() => {
                                setPreviewRecord(rec);
                                setVerifyNote(rec.verificationNote || '');
                              }}
                              className="group relative w-16 h-12 rounded-lg overflow-hidden border border-neutral-200 cursor-pointer"
                              title={cp.areaLabel}
                            >
                              <img src={cp.photoUrl} alt={cp.areaLabel} className="w-full h-full object-cover" />
                              <span className="absolute inset-x-0 bottom-0 bg-black/65 text-white text-[9px] px-1 truncate">
                                {cp.areaLabel}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selfie + Cleaning Proof Lightbox & Owner/Manager Verification */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <div className="text-sm font-bold text-[#14261C]">
                  {previewRecord.staffName} ·{' '}
                  {previewRecord.type === 'clock_in' ? 'Absen Masuk (Opening)' : 'Absen Pulang (Closing)'}
                </div>
                <div className="text-[11px] font-mono text-neutral-500">
                  {formatKojiDateTime(previewRecord.createdAt)} · GPS {previewRecord.distanceMeters}m
                </div>
              </div>
              <button type="button" onClick={() => setPreviewRecord(null)} className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs font-bold text-[#14261C] mb-1.5">Foto Selfie Kehadiran</div>
                <img
                  src={previewRecord.photoUrl}
                  alt={previewRecord.staffName}
                  className="w-full max-h-64 object-contain bg-neutral-900 rounded-xl"
                />
              </div>

              {(previewRecord.cleaningPhotos || []).length > 0 && (
                <div>
                  <div className="text-xs font-bold text-[#14261C] mb-2">
                    Bukti Kebersihan Area — Sesi{' '}
                    {previewRecord.type === 'clock_out' ? 'Pulang (Closing)' : 'Masuk (Opening)'} (
                    {(previewRecord.cleaningPhotos || []).length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(previewRecord.cleaningPhotos || []).map((cp, idx) => (
                      <div key={`${cp.areaId}-${idx}`} className="border border-neutral-200 rounded-xl overflow-hidden bg-neutral-50">
                        <div className="relative">
                          <img src={cp.photoUrl} alt={cp.areaLabel} className="w-full h-40 object-cover bg-black" />
                          <span
                            className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              (cp.session || (previewRecord.type === 'clock_out' ? 'pulang' : 'masuk')) === 'pulang'
                                ? 'bg-[#EA580C] text-white'
                                : 'bg-[#14261C] text-[#F7F6F2]'
                            }`}
                          >
                            {(cp.session || (previewRecord.type === 'clock_out' ? 'pulang' : 'masuk')) === 'pulang'
                              ? 'Sesi Pulang'
                              : 'Sesi Masuk'}
                          </span>
                        </div>
                        <div className="p-2.5 text-xs">
                          <div className="font-bold text-[#14261C]">{cp.areaLabel}</div>
                          {cp.note && <div className="text-neutral-600 text-[11px] mt-0.5">{cp.note}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewRecord.handoverNote && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900">
                  <strong>Catatan Handover:</strong> {previewRecord.handoverNote}
                </div>
              )}

              {isManagerOrOwner && useServerOps && (
                <div className="rounded-xl border border-neutral-200 bg-[#F7F6F2] p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-[#14261C]">Verifikasi Owner / Manager</div>
                  <input
                    type="text"
                    maxLength={240}
                    value={verifyNote}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    placeholder="Catatan opsional (mis. Halaman masih ada daun, mohon disapu ulang)"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => handleVerifyRecord(previewRecord, 'verified')}
                      className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Setujui Bukti ✓
                    </button>
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => handleVerifyRecord(previewRecord, 'redo')}
                      className="px-4 py-2 rounded-lg border border-red-300 bg-red-50 text-red-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Minta Foto Ulang
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2-Session Comparison Modal: Masuk (Opening) vs Pulang (Closing) */}
      {compareOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75"
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <div className="text-sm font-bold text-[#14261C]">
                  Perbandingan Foto Area — Sesi Masuk vs Pulang ({todayKey})
                </div>
                <div className="text-[11px] text-neutral-500">
                  Bandingkan kondisi awal buka (opening) dan kondisi setelah tutup (closing) untuk setiap area.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {CLEANING_AREAS.map((area) => {
                const covIn = todaySessionCoverage.masuk.get(area.id);
                const covOut = todaySessionCoverage.pulang.get(area.id);
                return (
                  <div key={area.id} className="border border-neutral-200 rounded-xl p-3.5 space-y-2.5 bg-[#F7F6F2]/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-xs text-[#14261C]">{area.label}</div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          covIn && covOut
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {covIn && covOut
                          ? 'Lengkap 2 Sesi ✓'
                          : covIn
                          ? 'Menunggu Sesi Pulang'
                          : covOut
                          ? 'Belum Ada Sesi Masuk'
                          : 'Belum Ada Foto'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
                        <div className="px-3 py-1.5 bg-[#14261C] text-[#F7F6F2] text-[10px] font-mono uppercase tracking-wider flex justify-between">
                          <span>Sesi 1 · Masuk</span>
                          <span>{covIn ? covIn.staffName : '—'}</span>
                        </div>
                        {covIn ? (
                          <div>
                            <img src={covIn.photoUrl} alt={`${area.label} Masuk`} className="w-full h-44 object-cover bg-black" />
                            <div className="p-2 text-[11px] text-neutral-600 flex items-center justify-between gap-2">
                              <span className="truncate">{covIn.note || 'Tanpa catatan'}</span>
                              <span className="shrink-0 font-mono text-[10px]">{formatKojiDateTime(covIn.createdAt)}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="h-44 flex items-center justify-center text-xs text-neutral-400">
                            Belum ada foto saat masuk
                          </div>
                        )}
                      </div>
                      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
                        <div className="px-3 py-1.5 bg-[#EA580C] text-white text-[10px] font-mono uppercase tracking-wider flex justify-between">
                          <span>Sesi 2 · Pulang</span>
                          <span>{covOut ? covOut.staffName : '—'}</span>
                        </div>
                        {covOut ? (
                          <div>
                            <img src={covOut.photoUrl} alt={`${area.label} Pulang`} className="w-full h-44 object-cover bg-black" />
                            <div className="p-2 text-[11px] text-neutral-600 flex items-center justify-between gap-2">
                              <span className="truncate">{covOut.note || 'Tanpa catatan'}</span>
                              <span className="shrink-0 font-mono text-[10px]">{formatKojiDateTime(covOut.createdAt)}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="h-44 flex items-center justify-center text-xs text-neutral-400">
                            Belum ada foto saat pulang
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Facility Issue Report Modal */}
      {issueOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65" onClick={() => setIssueOpen(false)}>
          <form
            onSubmit={handleQuickIssueSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#EA580C]" /> Lapor Kendala / Kerusakan Alat
              </div>
              <button type="button" onClick={() => setIssueOpen(false)} className="p-1 rounded hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Judul Kendala *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
                placeholder="Contoh: Lampu area outdoor mati"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Area</label>
                <select
                  value={issueArea}
                  onChange={(e) => setIssueArea(e.target.value as CleaningAreaId)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
                >
                  {CLEANING_AREAS.map((a) => (
                    <option key={a.id} value={a.id}>{a.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Prioritas</label>
                <select
                  value={issueSeverity}
                  onChange={(e) => setIssueSeverity(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
                >
                  <option value="low">Rendah</option>
                  <option value="medium">Sedang</option>
                  <option value="high">Mendesak</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Detail</label>
              <textarea
                rows={3}
                maxLength={400}
                value={issueDesc}
                onChange={(e) => setIssueDesc(e.target.value)}
                placeholder="Jelaskan kondisi kendala..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>
            <div>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 text-xs font-semibold cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
                {issuePhoto ? 'Ganti Foto Bukti' : 'Tambah Foto (Opsional)'}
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
                      setIssuePhoto(await compressImageFile(f, 1080, 0.8));
                    } catch {
                      onToast('Gagal membaca foto.');
                    }
                  }}
                />
              </label>
              {issuePhoto && (
                <img src={issuePhoto} alt="Bukti kendala" className="mt-2 w-full h-28 object-cover rounded-lg border border-neutral-200" />
              )}
            </div>
            <button
              type="submit"
              disabled={issueBusy || issueTitle.trim().length < 3}
              className="w-full py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {issueBusy ? 'Mengirim...' : 'Kirim Laporan Kendala'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
