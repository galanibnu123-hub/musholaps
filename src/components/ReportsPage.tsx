import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FolderArchive,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  CATEGORY_OPTIONS,
  type AppPage,
  type ReportType,
  type UserProfile,
  type WorkCategory,
  type WorkPlan,
  type WorkProgram,
  type WorkReport,
} from '../lib/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatBytes,
  formatDateKeyShort,
  getJakartaParts,
} from '../lib/dateUtils';
import {
  deletePhotoFromServer,
  uploadPhotoToServer,
  type CompressedPhoto,
} from '../lib/photoUpload';
import { BLUEPRINT_LIMITS, clampString } from '../lib/validation';
import { PhotoCapture } from './PhotoCapture';

interface ReportsPageProps {
  profile: UserProfile;
  isAdmin: boolean;
  reports: WorkReport[];
  plans: WorkPlan[];
  programs: WorkProgram[];
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function ReportsPage({
  profile,
  isAdmin,
  reports,
  plans,
  programs,
  onRefresh,
  onNavigate,
}: ReportsPageProps) {
  const nowParts = useMemo(() => getJakartaParts(), []);

  const [reportType, setReportType] = useState<ReportType>('progress');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WorkCategory>('Kebersihan');
  const [location, setLocation] = useState('Area Utama Mushola Padalarang');
  const [linkedPlanId, setLinkedPlanId] = useState('');
  const [linkedProgramId, setLinkedProgramId] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [listFilter, setListFilter] = useState<'semua' | ReportType>('semua');

  const stampText = `${
    reportType === 'progress' ? 'PROGRESS KERJA' : 'HASIL KERJA'
  } · ${nowParts.dayName}, ${formatDateKeyShort(nowParts.dateKey)} · ${nowParts.timeShort} WIB`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanTitle = clampString(title, BLUEPRINT_LIMITS.title);
    const cleanLocation = clampString(location, BLUEPRINT_LIMITS.location);

    if (cleanTitle.length < 2) {
      setFeedback({ type: 'err', text: 'Judul laporan minimal 2 karakter.' });
      return;
    }
    if (!cleanLocation) {
      setFeedback({ type: 'err', text: 'Lokasi pekerjaan wajib diisi.' });
      return;
    }
    if (!photo) {
      setFeedback({
        type: 'err',
        text: `Harap ambil atau unggah foto laporan ${
          reportType === 'progress' ? 'progress kerja' : 'hasil kerja'
        }.`,
      });
      return;
    }

    setSubmitting(true);
    const current = getJakartaParts();
    const expectedFolder = reportType === 'progress' ? 'laporan-progress' : 'laporan-hasil';

    try {
      const uploaded = await uploadPhotoToServer(reportType, cleanTitle, photo);

      await addDoc(collection(db, 'workReports'), {
        userId: profile.uid,
        reporterName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayName),
        reportType,
        title: cleanTitle,
        category,
        workDate: current.dateKey,
        workTime: current.timeShort,
        dayName: current.dayName,
        location: cleanLocation,
        description: clampString(description, BLUEPRINT_LIMITS.description),
        linkedPlanId: linkedPlanId || '',
        linkedProgramId: linkedProgramId || '',
        folderName: expectedFolder,
        photoUrl: uploaded.url,
        photoStoragePath: uploaded.storagePath,
        photoFileName: uploaded.fileName,
        photoMimeType: uploaded.mimeType,
        photoSizeBytes: uploaded.sizeBytes,
        photoWidth: uploaded.width,
        photoHeight: uploaded.height,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setDescription('');
      setPhoto(null);
      setLinkedPlanId('');
      setLinkedProgramId('');
      setFeedback({
        type: 'ok',
        text: `Laporan foto ${
          reportType === 'progress' ? 'progress' : 'hasil'
        } berhasil disimpan ke folder uploads/${expectedFolder}/.`,
      });
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'workReports');
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan laporan foto.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (rep: WorkReport) => {
    try {
      await deleteDoc(doc(db, 'workReports', rep.id));
      await deletePhotoFromServer(rep.reportType, rep.photoFileName);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workReports/${rep.id}`);
    }
  };

  const filteredReports = reports.filter(
    (r) => listFilter === 'semua' || r.reportType === listFilter
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">
            Upload Foto Laporan Progress &amp; Hasil Kerja
          </h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            Setiap foto otomatis diklasifikasikan ke folder penyimpanan progress atau hasil kerja
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('archive')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0D4A32] bg-[#EBF3EF] hover:bg-[#dcebe3] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <FolderArchive className="w-4 h-4" />
          Buka File Penyimpanan
        </button>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-6"
      >
        {/* Report Type Switcher */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#111C16]">Pilih Jenis Laporan Foto</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setReportType('progress')}
              className={`p-4 rounded-xl border text-left transition-colors ${
                reportType === 'progress'
                  ? 'border-[#0D4A32] bg-[#EBF3EF]'
                  : 'border-[#E0E6E2] bg-[#FAFBF9] hover:bg-[#F3F6F4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-semibold text-[#111C16]">
                  Laporan Progress Kerja
                </span>
                {reportType === 'progress' && (
                  <CheckCircle2 className="w-4 h-4 text-[#0D4A32] shrink-0" />
                )}
              </div>
              <div className="text-xs text-[#52635A]">
                Dokumentasi pekerjaan sedang berlangsung · Folder:{' '}
                <span className="font-mono text-[#0D4A32]">laporan-progress/</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setReportType('hasil')}
              className={`p-4 rounded-xl border text-left transition-colors ${
                reportType === 'hasil'
                  ? 'border-[#9E7B3B] bg-[#F7F2E7]'
                  : 'border-[#E0E6E2] bg-[#FAFBF9] hover:bg-[#F3F6F4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-semibold text-[#111C16]">
                  Laporan Hasil Kerja
                </span>
                {reportType === 'hasil' && (
                  <CheckCircle2 className="w-4 h-4 text-[#9E7B3B] shrink-0" />
                )}
              </div>
              <div className="text-xs text-[#52635A]">
                Dokumentasi kondisi akhir selesai kerja · Folder:{' '}
                <span className="font-mono text-[#805F22]">laporan-hasil/</span>
              </div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Judul Laporan
              </label>
              <input
                type="text"
                value={title}
                maxLength={BLUEPRINT_LIMITS.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  reportType === 'progress'
                    ? 'Mis. Proses pembersihan area wudhu pria'
                    : 'Mis. Hasil akhir penataan saf & mukena mushola'
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                  Kategori Pekerjaan
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as WorkCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                  Lokasi Area
                </label>
                <input
                  type="text"
                  value={location}
                  maxLength={BLUEPRINT_LIMITS.location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                  Tautkan Rencana Kerja (Opsional)
                </label>
                <select
                  value={linkedPlanId}
                  onChange={(e) => setLinkedPlanId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                >
                  <option value="">— Tanpa tautan —</option>
                  {plans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                  Tautkan Program Kerja (Opsional)
                </label>
                <select
                  value={linkedProgramId}
                  onChange={(e) => setLinkedProgramId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                >
                  <option value="">— Tanpa tautan —</option>
                  {programs.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code} · {pr.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Keterangan / Catatan Laporan
              </label>
              <textarea
                rows={3}
                value={description}
                maxLength={BLUEPRINT_LIMITS.description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan kondisi lapangan, kendala yang ditemukan, atau hasil akhir yang dicapai."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32] resize-none"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <PhotoCapture
              label={
                reportType === 'progress'
                  ? 'Unggah Foto Progress Kerja'
                  : 'Unggah Foto Hasil Kerja'
              }
              helperText={`Tersimpan permanen di folder uploads/${
                reportType === 'progress' ? 'laporan-progress' : 'laporan-hasil'
              }/ dengan nama file unik & cap waktu WIB.`}
              value={photo}
              onChange={setPhoto}
              stampText={stampText}
              defaultFacing="environment"
            />
          </div>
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

        <div className="flex justify-end pt-2 border-t border-[#EDF1EE]">
          <button
            type="submit"
            disabled={submitting || !photo}
            className={`inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50 ${
              reportType === 'progress'
                ? 'bg-[#0D4A32] hover:bg-[#083322]'
                : 'bg-[#9E7B3B] hover:bg-[#82642f]'
            }`}
          >
            <Upload className="w-4 h-4" />
            {submitting
              ? 'Mengunggah ke Folder Arsip...'
              : reportType === 'progress'
              ? 'Simpan Laporan Progress'
              : 'Simpan Laporan Hasil'}
          </button>
        </div>
      </form>

      {/* Recent Submissions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#111C16]">
            Riwayat Unggahan Laporan ({filteredReports.length})
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#EBF0EC] rounded-lg">
            {([
              { key: 'semua', label: 'Semua' },
              { key: 'progress', label: 'Progress Kerja' },
              { key: 'hasil', label: 'Hasil Kerja' },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setListFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  listFilter === tab.key
                    ? 'bg-white text-[#111C16] shadow-xs'
                    : 'text-[#52635A] hover:text-[#111C16]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <div className="bg-white border border-[#E0E6E2] rounded-xl p-8 text-center text-sm text-[#52635A]">
            Belum ada foto laporan pada kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredReports.map((rep) => (
              <article
                key={rep.id}
                className="bg-white border border-[#E0E6E2] rounded-xl overflow-hidden flex flex-col"
              >
                <img
                  src={rep.photoUrl}
                  alt={rep.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-48 object-cover bg-[#F6F8F6]"
                />
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="text-xs flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        rep.reportType === 'progress'
                          ? 'text-[#0D4A32]'
                          : 'text-[#9E7B3B]'
                      }`}
                    >
                      {rep.reportType === 'progress' ? 'Progress Kerja' : 'Hasil Kerja'}
                    </span>
                    <span className="font-mono tabular-nums text-[#52635A]">
                      {formatDateKeyShort(rep.workDate)} · {rep.workTime}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#111C16] leading-snug">
                    {rep.title}
                  </h3>
                  <div className="text-xs text-[#52635A]">
                    {rep.category} · {rep.location}
                  </div>
                  {rep.description && (
                    <p className="text-xs text-[#52635A] line-clamp-2 leading-relaxed">
                      {rep.description}
                    </p>
                  )}
                  <div className="pt-2.5 mt-auto border-t border-[#EDF1EE] flex items-center justify-between gap-2 text-[11px] text-[#7D8F85]">
                    <span className="font-mono truncate">
                      {formatBytes(rep.photoSizeBytes)} · {rep.folderName}
                    </span>
                    {(isAdmin || rep.userId === profile.uid) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(rep)}
                        className="text-red-700 hover:underline font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
