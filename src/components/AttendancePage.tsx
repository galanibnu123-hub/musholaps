import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  Trash2,
  X,
} from 'lucide-react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  SHIFT_OPTIONS,
  type AttendanceRecord,
  type ShiftOption,
  type UserProfile,
} from '../lib/types';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  formatDateKeyLong,
  formatDateKeyShort,
  formatDuration,
  getJakartaParts,
} from '../lib/dateUtils';
import {
  deletePhotoFromServer,
  downloadCsv,
  triggerFileDownload,
  uploadPhotoToServer,
  type CompressedPhoto,
} from '../lib/photoUpload';
import { BLUEPRINT_LIMITS, clampString } from '../lib/validation';
import { PhotoCapture } from './PhotoCapture';

interface AttendancePageProps {
  profile: UserProfile;
  isAdmin: boolean;
  records: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

export function AttendancePage({
  profile,
  isAdmin,
  records,
  onRefresh,
}: AttendancePageProps) {
  const [nowParts, setNowParts] = useState(() => getJakartaParts());
  const [shift, setShift] = useState<ShiftOption>(profile.defaultShift);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowParts(getJakartaParts()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayRecord = records.find(
    (r) => r.userId === profile.uid && r.dateKey === nowParts.dateKey
  );

  const mode: 'in' | 'out' | 'done' = !todayRecord
    ? 'in'
    : todayRecord.status === 'in_progress'
    ? 'out'
    : 'done';

  const stampText = `${nowParts.dayName}, ${nowParts.formattedLong.split(', ')[1]} · ${nowParts.timeFull} WIB · Mushola KCIC Padalarang`;

  const handleClockIn = async () => {
    if (!photo) {
      setFeedback({ type: 'err', text: 'Wajib mengambil atau mengunggah foto absensi masuk.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const current = getJakartaParts();
    const recordId = `${profile.uid}_${current.dateKey}`;

    try {
      const uploaded = await uploadPhotoToServer(
        'absensi',
        `masuk-${current.dateKey}`,
        photo
      );

      await setDoc(doc(db, 'attendance', recordId), {
        userId: profile.uid,
        userName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayName),
        dateKey: current.dateKey,
        dayName: current.dayName,
        shift,
        clockInTime: current.timeShort,
        clockInTimestamp: Date.now(),
        clockInPhotoUrl: uploaded.url,
        clockInPhotoPath: uploaded.storagePath,
        clockInFileName: uploaded.fileName,
        clockInNote: clampString(note, BLUEPRINT_LIMITS.note),
        clockOutTime: '',
        clockOutTimestamp: 0,
        clockOutPhotoUrl: '',
        clockOutPhotoPath: '',
        clockOutFileName: '',
        clockOutNote: '',
        status: 'in_progress',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setPhoto(null);
      setNote('');
      setFeedback({
        type: 'ok',
        text: `Absensi masuk berhasil dicatat pada ${current.dayName}, ${formatDateKeyShort(current.dateKey)} pukul ${current.timeShort} WIB.`,
      });
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, `attendance/${recordId}`);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan absensi masuk.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    if (!todayRecord) return;
    if (!photo) {
      setFeedback({ type: 'err', text: 'Wajib mengambil atau mengunggah foto absensi pulang.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const current = getJakartaParts();

    try {
      const uploaded = await uploadPhotoToServer(
        'absensi',
        `pulang-${todayRecord.dateKey}`,
        photo
      );

      await updateDoc(doc(db, 'attendance', todayRecord.id), {
        clockOutTime: current.timeShort,
        clockOutTimestamp: Date.now(),
        clockOutPhotoUrl: uploaded.url,
        clockOutPhotoPath: uploaded.storagePath,
        clockOutFileName: uploaded.fileName,
        clockOutNote: clampString(note, BLUEPRINT_LIMITS.note),
        status: 'completed',
        updatedAt: serverTimestamp(),
      });

      setPhoto(null);
      setNote('');
      setFeedback({
        type: 'ok',
        text: `Absensi pulang berhasil dicatat pukul ${current.timeShort} WIB.`,
      });
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `attendance/${todayRecord.id}`);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan absensi pulang.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async (rec: AttendanceRecord) => {
    try {
      await deleteDoc(doc(db, 'attendance', rec.id));
      if (rec.clockInFileName) {
        await deletePhotoFromServer('absensi', rec.clockInFileName);
      }
      if (rec.clockOutFileName) {
        await deletePhotoFromServer('absensi', rec.clockOutFileName);
      }
      setPreviewRecord(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `attendance/${rec.id}`);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `rekap-absensi-mushola-kcic-${nowParts.dateKey}.csv`,
      [
        'Tanggal',
        'Hari',
        'Nama Petugas',
        'Shift',
        'Jam Masuk',
        'File Foto Masuk',
        'Catatan Masuk',
        'Jam Pulang',
        'File Foto Pulang',
        'Catatan Pulang',
        'Durasi Kerja',
        'Status',
      ],
      records.map((r) => [
        r.dateKey,
        r.dayName,
        r.userName,
        r.shift,
        r.clockInTime,
        r.clockInPhotoPath,
        r.clockInNote,
        r.clockOutTime || '-',
        r.clockOutPhotoPath || '-',
        r.clockOutNote || '-',
        formatDuration(r.clockInTimestamp, r.clockOutTimestamp),
        r.status === 'completed' ? 'Lengkap' : 'Belum Pulang',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Time Strip */}
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">
            Absensi Foto Masuk &amp; Pulang Kerja
          </h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            {nowParts.formattedLong} · Stasiun Kereta Cepat Padalarang
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-lg bg-[#EBF3EF] text-[#0D4A32] flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-right">
            <div className="font-mono tabular-nums text-2xl font-bold text-[#0D4A32] leading-none">
              {nowParts.timeFull}
            </div>
            <div className="text-[11px] font-medium text-[#52635A] mt-1">
              Waktu Indonesia Barat (WIB)
            </div>
          </div>
        </div>
      </div>

      {/* Main Attendance Action Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#E0E6E2] pb-4">
            <div className="flex items-center gap-2.5">
              {mode === 'in' ? (
                <LogIn className="w-5 h-5 text-[#0D4A32]" />
              ) : mode === 'out' ? (
                <LogOut className="w-5 h-5 text-[#9E7B3B]" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#0D4A32]" />
              )}
              <h2 className="text-base font-semibold text-[#111C16]">
                {mode === 'in'
                  ? 'Formulir Absensi Masuk'
                  : mode === 'out'
                  ? 'Formulir Absensi Pulang'
                  : 'Absensi Hari Ini Lengkap'}
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#52635A]">
              {nowParts.dateKey}
            </span>
          </div>

          {mode === 'done' && todayRecord ? (
            <div className="space-y-4">
              <p className="text-sm text-[#52635A]">
                Anda telah menyelesaikan absensi masuk dan pulang untuk{' '}
                <strong className="text-[#111C16]">{formatDateKeyLong(todayRecord.dateKey)}</strong>.
                Total durasi bertugas:{' '}
                <strong className="font-mono text-[#0D4A32]">
                  {formatDuration(todayRecord.clockInTimestamp, todayRecord.clockOutTimestamp)}
                </strong>
                .
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-[#E0E6E2] rounded-lg overflow-hidden">
                  <img
                    src={todayRecord.clockInPhotoUrl}
                    alt="Foto Absensi Masuk"
                    referrerPolicy="no-referrer"
                    className="w-full h-48 object-cover"
                  />
                  <div className="p-3 bg-[#FAFBF9] border-t border-[#E0E6E2]">
                    <div className="text-xs font-semibold text-[#0D4A32]">Absensi Masuk</div>
                    <div className="text-xs font-mono tabular-nums text-[#111C16] mt-0.5">
                      {todayRecord.dayName}, {formatDateKeyShort(todayRecord.dateKey)} · {todayRecord.clockInTime} WIB
                    </div>
                  </div>
                </div>

                <div className="border border-[#E0E6E2] rounded-lg overflow-hidden">
                  <img
                    src={todayRecord.clockOutPhotoUrl}
                    alt="Foto Absensi Pulang"
                    referrerPolicy="no-referrer"
                    className="w-full h-48 object-cover"
                  />
                  <div className="p-3 bg-[#FAFBF9] border-t border-[#E0E6E2]">
                    <div className="text-xs font-semibold text-[#9E7B3B]">Absensi Pulang</div>
                    <div className="text-xs font-mono tabular-nums text-[#111C16] mt-0.5">
                      {todayRecord.dayName}, {formatDateKeyShort(todayRecord.dateKey)} · {todayRecord.clockOutTime} WIB
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {mode === 'in' && (
                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                    Pilih Shift Kerja
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as ShiftOption)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                  >
                    {SHIFT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mode === 'out' && todayRecord && (
                <div className="p-3.5 rounded-lg bg-[#EBF3EF] text-xs text-[#0D4A32] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Absensi masuk tercatat pukul{' '}
                    <strong className="font-mono tabular-nums">{todayRecord.clockInTime} WIB</strong>{' '}
                    ({todayRecord.shift})
                  </span>
                  <span className="font-mono tabular-nums">
                    Berjalan: {formatDuration(todayRecord.clockInTimestamp, Date.now())}
                  </span>
                </div>
              )}

              <PhotoCapture
                label={mode === 'in' ? 'Foto Bukti Absensi Masuk' : 'Foto Bukti Absensi Pulang'}
                helperText="Foto akan dicap tanggal & jam WIB saat diambil via kamera, lalu diarsipkan di folder absensi."
                value={photo}
                onChange={setPhoto}
                stampText={stampText}
                defaultFacing="user"
              />

              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                  Catatan Kehadiran (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  maxLength={BLUEPRINT_LIMITS.note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    mode === 'in'
                      ? 'Mis. Kondisi awal mushola bersih, persiapan sholat Subuh.'
                      : 'Mis. Serah terima shift sore selesai, perlengkapan lengkap.'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32] resize-none"
                />
              </div>

              {feedback && (
                <div
                  className={`rounded-lg px-4 py-3 text-xs font-medium ${
                    feedback.type === 'ok'
                      ? 'bg-[#EBF3EF] text-[#0D4A32]'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || !photo}
                onClick={mode === 'in' ? handleClockIn : handleClockOut}
                className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  mode === 'in'
                    ? 'bg-[#0D4A32] hover:bg-[#083322]'
                    : 'bg-[#9E7B3B] hover:bg-[#82642f]'
                }`}
              >
                {mode === 'in' ? <LogIn className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
                {submitting
                  ? 'Menyimpan Foto & Data...'
                  : mode === 'in'
                  ? `Simpan Absensi Masuk (${nowParts.timeShort} WIB)`
                  : `Simpan Absensi Pulang (${nowParts.timeShort} WIB)`}
              </button>
            </div>
          )}
        </section>

        {/* Today's Card Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#111C16] border-b border-[#E0E6E2] pb-3">
            Ringkasan Kehadiran Hari Ini
          </h2>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#52635A]">Hari / Tanggal</dt>
              <dd className="font-mono tabular-nums text-[#111C16] font-medium text-right">
                {nowParts.dayName}, {formatDateKeyShort(nowParts.dateKey)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#52635A]">Petugas</dt>
              <dd className="text-[#111C16] font-medium text-right">{profile.displayName}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#52635A]">Shift</dt>
              <dd className="text-[#111C16] font-medium text-right">
                {todayRecord ? todayRecord.shift : shift}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EDF1EE]">
              <dt className="text-[#52635A]">Jam Masuk</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#0D4A32]">
                {todayRecord ? `${todayRecord.clockInTime} WIB` : 'Belum tercatat'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#52635A]">Jam Pulang</dt>
              <dd className="font-mono tabular-nums font-semibold text-[#9E7B3B]">
                {todayRecord?.clockOutTime
                  ? `${todayRecord.clockOutTime} WIB`
                  : 'Belum tercatat'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#52635A]">Total Durasi</dt>
              <dd className="font-mono tabular-nums text-[#111C16]">
                {todayRecord
                  ? formatDuration(todayRecord.clockInTimestamp, todayRecord.clockOutTimestamp)
                  : '—'}
              </dd>
            </div>
          </dl>

          {todayRecord?.clockInPhotoUrl && mode === 'out' && (
            <div className="pt-3 border-t border-[#EDF1EE]">
              <div className="text-xs font-medium text-[#52635A] mb-2">
                Foto Masuk Hari Ini
              </div>
              <img
                src={todayRecord.clockInPhotoUrl}
                alt="Foto Absensi Masuk"
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover rounded-lg border border-[#E0E6E2]"
              />
            </div>
          )}
        </aside>
      </div>

      {/* Attendance History Table */}
      <section className="bg-white border border-[#E0E6E2] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E0E6E2] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111C16]">
              Riwayat Absensi &amp; Bukti Foto
            </h2>
            <p className="text-xs text-[#52635A] mt-0.5">
              Klik baris untuk melihat foto masuk &amp; pulang secara lengkap
            </p>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111C16] bg-white border border-[#D4DDD7] hover:bg-[#EBF3EF] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh CSV Rekap
            </button>
          )}
        </div>

        {records.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#52635A]">
            Belum ada riwayat absensi yang tersimpan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E0E6E2] bg-[#FAFBF9] text-xs font-semibold text-[#52635A]">
                  <th className="py-3 px-5 whitespace-nowrap">Hari &amp; Tanggal</th>
                  <th className="py-3 px-4 whitespace-nowrap">Petugas</th>
                  <th className="py-3 px-4 whitespace-nowrap">Masuk</th>
                  <th className="py-3 px-4 whitespace-nowrap">Pulang</th>
                  <th className="py-3 px-4 whitespace-nowrap">Durasi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Foto</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EE] text-sm">
                {records.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => setPreviewRecord(rec)}
                    className="hover:bg-[#FAFBF9] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="font-medium text-[#111C16]">{rec.dayName}</div>
                      <div className="text-xs font-mono tabular-nums text-[#52635A]">
                        {formatDateKeyShort(rec.dateKey)}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-[#111C16]">{rec.userName}</div>
                      <div className="text-xs text-[#52635A]">{rec.shift.split(' ')[0]}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#0D4A32] font-medium whitespace-nowrap">
                      {rec.clockInTime}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#9E7B3B] font-medium whitespace-nowrap">
                      {rec.clockOutTime || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#52635A] whitespace-nowrap">
                      {formatDuration(rec.clockInTimestamp, rec.clockOutTimestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {rec.clockInPhotoUrl && (
                          <img
                            src={rec.clockInPhotoUrl}
                            alt="Masuk"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded object-cover border border-[#E0E6E2]"
                          />
                        )}
                        {rec.clockOutPhotoUrl && (
                          <img
                            src={rec.clockOutPhotoUrl}
                            alt="Pulang"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded object-cover border border-[#E0E6E2]"
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap text-xs font-medium text-[#52635A]">
                      {rec.status === 'completed' ? 'Lengkap' : 'Belum Pulang'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detail Preview Modal */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E0E6E2] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E0E6E2] flex items-center justify-between gap-4 sticky top-0 bg-white">
              <div>
                <h3 className="text-base font-semibold text-[#111C16]">
                  Detail Absensi · {formatDateKeyLong(previewRecord.dateKey)}
                </h3>
                <p className="text-xs text-[#52635A]">
                  {previewRecord.userName} · {previewRecord.shift}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 text-[#52635A] hover:text-[#111C16] rounded-lg hover:bg-[#F6F8F6]"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-[#E0E6E2] rounded-lg overflow-hidden">
                  <img
                    src={previewRecord.clockInPhotoUrl}
                    alt="Foto Absensi Masuk"
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover bg-[#F6F8F6]"
                  />
                  <div className="p-3.5 space-y-1.5 border-t border-[#E0E6E2]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0D4A32]">Absensi Masuk</span>
                      <span className="text-xs font-mono tabular-nums font-semibold">
                        {previewRecord.clockInTime} WIB
                      </span>
                    </div>
                    {previewRecord.clockInNote && (
                      <p className="text-xs text-[#52635A]">{previewRecord.clockInNote}</p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          previewRecord.clockInPhotoUrl,
                          previewRecord.clockInFileName
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D4A32] hover:underline pt-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Foto Masuk
                    </button>
                  </div>
                </div>

                <div className="border border-[#E0E6E2] rounded-lg overflow-hidden flex flex-col">
                  {previewRecord.clockOutPhotoUrl ? (
                    <>
                      <img
                        src={previewRecord.clockOutPhotoUrl}
                        alt="Foto Absensi Pulang"
                        referrerPolicy="no-referrer"
                        className="w-full h-56 object-cover bg-[#F6F8F6]"
                      />
                      <div className="p-3.5 space-y-1.5 border-t border-[#E0E6E2] flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#9E7B3B]">
                            Absensi Pulang
                          </span>
                          <span className="text-xs font-mono tabular-nums font-semibold">
                            {previewRecord.clockOutTime} WIB
                          </span>
                        </div>
                        {previewRecord.clockOutNote && (
                          <p className="text-xs text-[#52635A]">{previewRecord.clockOutNote}</p>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileDownload(
                              previewRecord.clockOutPhotoUrl,
                              previewRecord.clockOutFileName
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D4A32] hover:underline pt-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh Foto Pulang
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 min-h-[224px] flex items-center justify-center p-6 text-center bg-[#FAFBF9]">
                      <p className="text-xs text-[#52635A]">
                        Belum ada foto absensi pulang yang diunggah.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {(isAdmin || previewRecord.userId === profile.uid) && (
                <div className="pt-3 border-t border-[#E0E6E2] flex items-center justify-between">
                  <span className="text-xs text-[#52635A] font-mono tabular-nums">
                    Durasi: {formatDuration(previewRecord.clockInTimestamp, previewRecord.clockOutTimestamp)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRecord(previewRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Catatan
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
