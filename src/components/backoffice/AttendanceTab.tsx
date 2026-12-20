import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceType,
  StaffRole,
  StoreConfig,
  calculateDistanceMeters,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import { STORE_INFO } from '../../data/kojiData';
import { db } from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';

interface AttendanceTabProps {
  userUid: string;
  staffEmail: string;
  staffName: string;
  staffRole: StaffRole;
  isManagerOrOwner: boolean;
  storeConfig: StoreConfig;
  attendanceRecords: AttendanceRecord[];
  onToast: (msg: string) => void;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AttendanceTab({
  userUid,
  staffEmail,
  staffName,
  staffRole,
  isManagerOrOwner,
  storeConfig,
  attendanceRecords,
  onToast,
}: AttendanceTabProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [attType, setAttType] = useState<AttendanceType>('clock_in');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<AttendanceRecord | null>(null);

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
    () =>
      attendanceRecords.filter((r) => r.staffUid === userUid && r.dateKey === todayKey),
    [attendanceRecords, userUid, todayKey]
  );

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
      setCameraError('Izin kamera ditolak atau tidak tersedia. Gunakan Upload Foto Selfie sebagai alternatif.');
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const targetW = Math.min(420, vw);
    const targetH = Math.round((vh / vw) * targetW);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    setPhotoDataUrl(dataUrl);
    stopCamera();
  };

  const handlePhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const targetW = Math.min(420, img.width || 420);
      const targetH = Math.round(((img.height || 420) / (img.width || 420)) * targetW);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, targetW, targetH);
      setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      stopCamera();
    };
    img.src = url;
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

    if (photoDataUrl.length > 155000) {
      onToast('Ukuran foto terlalu besar, silakan ambil ulang foto.');
      return;
    }

    setSubmitting(true);
    const recId = `att-${todayKey}-${userUid.slice(0, 8)}-${Date.now().toString(36)}`;
    try {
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
        createdAt: serverTimestamp(),
      });
      setPhotoDataUrl(null);
      setNotes('');
      onToast(
        `${attType === 'clock_in' ? 'Absen Masuk' : 'Absen Pulang'} tercatat (${distanceMeters}m dari outlet)!`
      );
    } catch (err) {
      console.error('attendance create failed', err);
      onToast(`Gagal menyimpan absensi: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Selfie + Radius Check-in Form */}
      <form
        onSubmit={handleSubmitAttendance}
        className="lg:col-span-5 bg-white border border-neutral-200 rounded-2xl p-5 space-y-4"
      >
        <div className="border-b border-neutral-200 pb-3">
          <h2 className="font-bold text-base m-0 text-[#14261C]">
            Absensi Foto &amp; Radius GPS Outlet
          </h2>
          <p className="text-xs text-neutral-500 m-0 mt-0.5">
            Outlet: ({storeLat}, {storeLng}) · Maks. Radius{' '}
            <strong className="font-mono text-[#14261C]">{radiusMeters} meter</strong>
          </p>
        </div>

        {/* Clock-in / Clock-out Type */}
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
            Absen Masuk (Clock-In)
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
            Absen Pulang (Clock-Out)
          </button>
        </div>

        {/* Step 1: GPS Location Verification */}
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
                Koordinat Anda: {coords.lat}, {coords.lng}
              </div>
              {!withinRadius && isManagerOrOwner && (
                <div className="text-[11px] mt-1 text-red-800">
                  Tip Owner/Manager: Perbarui koordinat GPS outlet di tab &ldquo;Pengaturan Toko&rdquo; jika sedang menguji di lokasi baru.
                </div>
              )}
            </div>
          )}

          {gpsError && (
            <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 p-2 rounded">
              {gpsError}
            </div>
          )}
        </div>

        {/* Step 2: Live Selfie Photo */}
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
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
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handlePhotoFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {cameraActive && (
            <div className="space-y-2">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-56 object-cover rounded-xl bg-black border border-neutral-300"
              />
              <button
                type="button"
                onClick={captureFromVideo}
                className="w-full py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
              >
                Ambil Foto Selfie Sekarang
              </button>
            </div>
          )}

          {photoDataUrl && !cameraActive && (
            <div className="relative">
              <img
                src={photoDataUrl}
                alt="Selfie Absensi"
                className="w-full h-56 object-cover rounded-xl border border-neutral-300"
              />
              <button
                type="button"
                onClick={() => setPhotoDataUrl(null)}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Foto Ulang
              </button>
            </div>
          )}

          {cameraError && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2 rounded">
              {cameraError}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Catatan Shift (Opsional)</label>
          <input
            type="text"
            maxLength={200}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Shift Pagi Bar / Opening Outlet..."
            className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={!photoDataUrl || !coords || !withinRadius || submitting}
          className="w-full py-3 rounded-xl bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] font-bold text-sm cursor-pointer disabled:opacity-45"
        >
          {submitting
            ? 'Menyimpan Absensi...'
            : !coords
            ? 'Klik "Cek Lokasi Saya" Terlebih Dahulu'
            : !withinRadius
            ? 'Di Luar Radius Outlet (Absensi Terkunci)'
            : !photoDataUrl
            ? 'Ambil / Upload Foto Selfie Terlebih Dahulu'
            : attType === 'clock_in'
            ? 'Kirim Absen Masuk ✓'
            : 'Kirim Absen Pulang ✓'}
        </button>
      </form>

      {/* Right: Today's Status & Full Team Attendance History */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase text-neutral-500">
              Status Kehadiran Anda Hari Ini ({todayKey})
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

        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
            <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#EA580C]" />
              Riwayat Absensi Foto &amp; Radius ({attendanceRecords.length})
            </div>
          </div>

          {attendanceRecords.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500">
              Belum ada catatan absensi tim lapangan.
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 max-h-[560px] overflow-y-auto">
              {attendanceRecords.map((rec) => (
                <div key={rec.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(rec)}
                      className="w-14 h-14 rounded-xl overflow-hidden border border-neutral-200 shrink-0 cursor-pointer bg-neutral-100"
                      title="Lihat foto selfie"
                    >
                      <img
                        src={rec.photoUrl}
                        alt={rec.staffName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-xs text-[#14261C]">{rec.staffName}</span>
                        <span
                          className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded font-bold ${
                            rec.type === 'clock_in'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {rec.type === 'clock_in' ? 'MASUK' : 'PULANG'}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-500 uppercase">
                          {rec.staffRole}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                        {formatKojiDateTime(rec.createdAt)} · {rec.distanceMeters}m dari outlet{' '}
                        {rec.withinRadius ? '✓' : '(Di luar radius)'}
                      </div>
                      {rec.notes && (
                        <div className="text-[11px] text-neutral-600 truncate mt-0.5">
                          {rec.notes}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Selfie Photo Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
              <div className="text-xs font-bold">
                {previewPhoto.staffName} · {previewPhoto.type === 'clock_in' ? 'Absen Masuk' : 'Absen Pulang'}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewPhoto.photoUrl}
              alt={previewPhoto.staffName}
              className="w-full max-h-[65vh] object-contain bg-black"
            />
            <div className="p-3.5 text-xs font-mono text-neutral-600 space-y-1">
              <div>Waktu: {formatKojiDateTime(previewPhoto.createdAt)}</div>
              <div>
                GPS: {previewPhoto.lat}, {previewPhoto.lng} ({previewPhoto.distanceMeters}m)
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
