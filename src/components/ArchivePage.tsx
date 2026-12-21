import { useMemo, useState } from 'react';
import {
  Download,
  Folder,
  FolderOpen,
  Grid2x2,
  List,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc } from 'firebase/firestore';
import type {
  ArchiveFileItem,
  AttendanceRecord,
  UserProfile,
  WorkPlan,
  WorkProgram,
  WorkReport,
} from '../lib/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatBytes,
  formatDateKeyLong,
  formatDateKeyShort,
  getMonthKey,
} from '../lib/dateUtils';
import {
  deletePhotoFromServer,
  downloadCsv,
  triggerFileDownload,
} from '../lib/photoUpload';

interface ArchivePageProps {
  profile: UserProfile;
  isAdmin: boolean;
  attendanceRecords: AttendanceRecord[];
  reports: WorkReport[];
  plans: WorkPlan[];
  programs: WorkProgram[];
  onRefresh: () => Promise<void>;
}

type FolderFilter = 'semua' | 'laporan-progress' | 'laporan-hasil' | 'absensi';

export function ArchivePage({
  profile,
  isAdmin,
  attendanceRecords,
  reports,
  plans,
  programs,
  onRefresh,
}: ArchivePageProps) {
  const [folderFilter, setFolderFilter] = useState<FolderFilter>('semua');
  const [monthFilter, setMonthFilter] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [activeFile, setActiveFile] = useState<ArchiveFileItem | null>(null);

  const planLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of plans) map.set(p.id, p.title);
    return map;
  }, [plans]);

  const programLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const pr of programs) map.set(pr.id, `${pr.code} · ${pr.title}`);
    return map;
  }, [programs]);

  const allFiles = useMemo<ArchiveFileItem[]>(() => {
    const items: ArchiveFileItem[] = [];

    for (const rep of reports) {
      items.push({
        id: `rep-${rep.id}`,
        sourceType: rep.reportType,
        folder: rep.folderName,
        apiCategory: rep.reportType,
        title: rep.title,
        category: rep.category,
        personName: rep.reporterName,
        dateKey: rep.workDate,
        dayName: rep.dayName,
        time: rep.workTime,
        location: rep.location,
        description: rep.description,
        fileName: rep.photoFileName,
        storagePath: rep.photoStoragePath,
        url: rep.photoUrl,
        mimeType: rep.photoMimeType,
        sizeBytes: rep.photoSizeBytes,
        width: rep.photoWidth,
        height: rep.photoHeight,
        linkedPlanId: rep.linkedPlanId,
        linkedProgramId: rep.linkedProgramId,
        canDelete: isAdmin || rep.userId === profile.uid,
        reportId: rep.id,
      });
    }

    for (const att of attendanceRecords) {
      if (att.clockInPhotoUrl && att.clockInFileName) {
        items.push({
          id: `att-in-${att.id}`,
          sourceType: 'absensi-masuk',
          folder: 'absensi',
          apiCategory: 'absensi',
          title: `Absensi Masuk · ${att.userName}`,
          category: att.shift,
          personName: att.userName,
          dateKey: att.dateKey,
          dayName: att.dayName,
          time: att.clockInTime,
          location: 'Mushola KCIC Padalarang',
          description: att.clockInNote,
          fileName: att.clockInFileName,
          storagePath: att.clockInPhotoPath,
          url: att.clockInPhotoUrl,
          mimeType: 'image/jpeg',
          canDelete: false,
        });
      }
      if (att.clockOutPhotoUrl && att.clockOutFileName) {
        items.push({
          id: `att-out-${att.id}`,
          sourceType: 'absensi-pulang',
          folder: 'absensi',
          apiCategory: 'absensi',
          title: `Absensi Pulang · ${att.userName}`,
          category: att.shift,
          personName: att.userName,
          dateKey: att.dateKey,
          dayName: att.dayName,
          time: att.clockOutTime,
          location: 'Mushola KCIC Padalarang',
          description: att.clockOutNote,
          fileName: att.clockOutFileName,
          storagePath: att.clockOutPhotoPath,
          url: att.clockOutPhotoUrl,
          mimeType: 'image/jpeg',
          canDelete: false,
        });
      }
    }

    return items.sort((a, b) => {
      const dateCmp = b.dateKey.localeCompare(a.dateKey);
      if (dateCmp !== 0) return dateCmp;
      return b.time.localeCompare(a.time);
    });
  }, [reports, attendanceRecords, isAdmin, profile.uid]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const f of allFiles) {
      set.add(getMonthKey(f.dateKey));
    }
    return Array.from(set).sort().reverse();
  }, [allFiles]);

  const folderCounts = useMemo(() => {
    return {
      semua: allFiles.length,
      'laporan-progress': allFiles.filter((f) => f.folder === 'laporan-progress').length,
      'laporan-hasil': allFiles.filter((f) => f.folder === 'laporan-hasil').length,
      absensi: allFiles.filter((f) => f.folder === 'absensi').length,
    };
  }, [allFiles]);

  const totalKnownBytes = useMemo(() => {
    return reports.reduce((sum, r) => sum + (r.photoSizeBytes || 0), 0);
  }, [reports]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFiles.filter((f) => {
      if (folderFilter !== 'semua' && f.folder !== folderFilter) return false;
      if (monthFilter !== 'semua' && !f.dateKey.startsWith(monthFilter)) return false;
      if (
        q &&
        !f.title.toLowerCase().includes(q) &&
        !f.fileName.toLowerCase().includes(q) &&
        !f.storagePath.toLowerCase().includes(q) &&
        !f.personName.toLowerCase().includes(q) &&
        !f.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allFiles, folderFilter, monthFilter, searchQuery]);

  const handleDeleteReportFile = async (item: ArchiveFileItem) => {
    if (!item.reportId || !item.canDelete) return;
    try {
      await deleteDoc(doc(db, 'workReports', item.reportId));
      await deletePhotoFromServer(item.apiCategory, item.fileName);
      setActiveFile(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workReports/${item.reportId}`);
    }
  };

  const handleExportManifest = () => {
    downloadCsv(
      `arsip-foto-mushola-kcic.csv`,
      [
        'Folder',
        'Jenis File',
        'Judul',
        'Nama File',
        'Path Penyimpanan',
        'Tanggal',
        'Hari',
        'Jam WIB',
        'Petugas',
        'Kategori',
        'Lokasi',
        'Ukuran',
        'Keterangan',
      ],
      filteredFiles.map((f) => [
        f.folder,
        sourceTypeLabel(f.sourceType),
        f.title,
        f.fileName,
        f.storagePath,
        f.dateKey,
        f.dayName,
        f.time,
        f.personName,
        f.category,
        f.location,
        formatBytes(f.sizeBytes),
        f.description || '-',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">
            File Penyimpanan Laporan Foto
          </h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            Direktori arsip terstruktur untuk foto laporan progress, laporan hasil, dan bukti absensi
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="text-xs font-mono tabular-nums text-[#52635A]">
            {allFiles.length} file · Laporan {formatBytes(totalKnownBytes)}
          </div>
          {filteredFiles.length > 0 && (
            <button
              type="button"
              onClick={handleExportManifest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111C16] bg-white border border-[#D4DDD7] hover:bg-[#EBF3EF] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Indeks CSV
            </button>
          )}
        </div>
      </div>

      {/* Folder Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {([
          {
            key: 'semua',
            label: 'Semua File Arsip',
            path: 'uploads/*',
            count: folderCounts.semua,
          },
          {
            key: 'laporan-progress',
            label: 'Laporan Progress',
            path: 'uploads/laporan-progress/',
            count: folderCounts['laporan-progress'],
          },
          {
            key: 'laporan-hasil',
            label: 'Laporan Hasil',
            path: 'uploads/laporan-hasil/',
            count: folderCounts['laporan-hasil'],
          },
          {
            key: 'absensi',
            label: 'Foto Absensi',
            path: 'uploads/absensi/',
            count: folderCounts.absensi,
          },
        ] as const).map((folder) => {
          const active = folderFilter === folder.key;
          return (
            <button
              key={folder.key}
              type="button"
              onClick={() => setFolderFilter(folder.key)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#0D4A32] bg-[#EBF3EF]'
                  : 'border-[#E0E6E2] bg-white hover:bg-[#FAFBF9]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                {active ? (
                  <FolderOpen className="w-5 h-5 text-[#0D4A32]" />
                ) : (
                  <Folder className="w-5 h-5 text-[#7D8F85]" />
                )}
                <span className="font-mono tabular-nums text-sm font-bold text-[#111C16]">
                  {folder.count}
                </span>
              </div>
              <div className="text-sm font-semibold text-[#111C16] truncate">
                {folder.label}
              </div>
              <div className="text-[11px] font-mono text-[#52635A] truncate mt-0.5">
                {folder.path}
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-[#52635A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama file, judul laporan, atau petugas..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
          >
            <option value="semua">Semua Bulan</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EBF0EC] rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Tampilan Grid"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              viewMode === 'grid'
                ? 'bg-white text-[#111C16] shadow-xs'
                : 'text-[#52635A] hover:text-[#111C16]'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Tampilan Tabel"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              viewMode === 'table'
                ? 'bg-white text-[#111C16] shadow-xs'
                : 'text-[#52635A] hover:text-[#111C16]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Tabel
          </button>
        </div>
      </div>

      {/* File Content */}
      {filteredFiles.length === 0 ? (
        <div className="bg-white border border-[#E0E6E2] rounded-xl p-10 text-center text-sm text-[#52635A]">
          Tidak ada file foto di folder ini.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredFiles.map((file) => (
            <article
              key={file.id}
              onClick={() => setActiveFile(file)}
              className="bg-white border border-[#E0E6E2] hover:border-[#0D4A32]/50 rounded-xl overflow-hidden cursor-pointer flex flex-col transition-colors"
            >
              <img
                src={file.url}
                alt={file.title}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover bg-[#F6F8F6]"
              />
              <div className="p-3.5 flex-1 flex flex-col gap-1.5">
                <div className="text-[11px] flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold truncate ${
                      file.sourceType === 'progress'
                        ? 'text-[#0D4A32]'
                        : file.sourceType === 'hasil'
                        ? 'text-[#9E7B3B]'
                        : 'text-[#52635A]'
                    }`}
                  >
                    {sourceTypeLabel(file.sourceType)}
                  </span>
                  <span className="font-mono tabular-nums text-[#7D8F85] shrink-0">
                    {formatDateKeyShort(file.dateKey)}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#111C16] line-clamp-1">
                  {file.title}
                </div>
                <div className="text-[11px] font-mono text-[#7D8F85] truncate mt-auto pt-1">
                  {file.fileName}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#E0E6E2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E0E6E2] bg-[#FAFBF9] text-xs font-semibold text-[#52635A]">
                  <th className="py-3 px-4 whitespace-nowrap">Pratinjau</th>
                  <th className="py-3 px-4 min-w-[200px]">Nama &amp; Path File</th>
                  <th className="py-3 px-4 whitespace-nowrap">Jenis</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tanggal &amp; Jam</th>
                  <th className="py-3 px-4 whitespace-nowrap">Petugas</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Ukuran</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Unduh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EE] text-xs">
                {filteredFiles.map((file) => (
                  <tr
                    key={file.id}
                    onClick={() => setActiveFile(file)}
                    className="hover:bg-[#FAFBF9] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <img
                        src={file.url}
                        alt={file.title}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded object-cover border border-[#E0E6E2]"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#111C16]">{file.title}</div>
                      <div className="font-mono text-[11px] text-[#7D8F85] truncate max-w-xs">
                        {file.storagePath}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#0D4A32]">
                      {sourceTypeLabel(file.sourceType)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-[#52635A]">
                      {formatDateKeyShort(file.dateKey)} · {file.time}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#111C16]">
                      {file.personName}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-right text-[#52635A]">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerFileDownload(file.url, file.fileName);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#0D4A32] hover:bg-[#EBF3EF] rounded-lg transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lightbox Inspector Modal */}
      {activeFile && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E0E6E2] w-full max-w-4xl max-h-[92vh] overflow-hidden grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-7 bg-[#082419] flex items-center justify-center min-h-[260px]">
              <img
                src={activeFile.url}
                alt={activeFile.title}
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[75vh] object-contain"
              />
            </div>

            <div className="md:col-span-5 flex flex-col max-h-[92vh] overflow-y-auto">
              <div className="px-5 py-4 border-b border-[#E0E6E2] flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-[#0D4A32]">
                    {sourceTypeLabel(activeFile.sourceType)}
                  </div>
                  <h3 className="text-base font-bold text-[#111C16] leading-snug mt-0.5">
                    {activeFile.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFile(null)}
                  className="p-1.5 text-[#52635A] hover:text-[#111C16] rounded-lg hover:bg-[#F6F8F6]"
                  aria-label="Tutup pratinjau"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <dl className="p-5 space-y-3 text-xs flex-1">
                <div>
                  <dt className="text-[#52635A] mb-0.5">Lokasi Penyimpanan</dt>
                  <dd className="font-mono text-[#111C16] break-all bg-[#F6F8F6] px-2.5 py-1.5 rounded border border-[#E0E6E2]">
                    {activeFile.storagePath}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Hari &amp; Tanggal</dt>
                    <dd className="text-[#111C16] font-medium">
                      {formatDateKeyLong(activeFile.dateKey)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Jam (WIB)</dt>
                    <dd className="font-mono tabular-nums text-[#111C16] font-medium">
                      {activeFile.time} WIB
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Petugas</dt>
                    <dd className="text-[#111C16] font-medium">{activeFile.personName}</dd>
                  </div>
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Kategori / Shift</dt>
                    <dd className="text-[#111C16] font-medium">{activeFile.category}</dd>
                  </div>
                </div>
                <div>
                  <dt className="text-[#52635A] mb-0.5">Area / Lokasi</dt>
                  <dd className="text-[#111C16]">{activeFile.location}</dd>
                </div>
                {(activeFile.width || activeFile.sizeBytes) && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-[#52635A] mb-0.5">Ukuran File</dt>
                      <dd className="font-mono tabular-nums text-[#111C16]">
                        {formatBytes(activeFile.sizeBytes)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#52635A] mb-0.5">Resolusi</dt>
                      <dd className="font-mono tabular-nums text-[#111C16]">
                        {activeFile.width && activeFile.height
                          ? `${activeFile.width}×${activeFile.height} px`
                          : '—'}
                      </dd>
                    </div>
                  </div>
                )}
                {activeFile.linkedPlanId && planLookup.get(activeFile.linkedPlanId) && (
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Terkait Rencana Kerja</dt>
                    <dd className="text-[#111C16] font-medium">
                      {planLookup.get(activeFile.linkedPlanId)}
                    </dd>
                  </div>
                )}
                {activeFile.linkedProgramId && programLookup.get(activeFile.linkedProgramId) && (
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Terkait Program Kerja</dt>
                    <dd className="text-[#111C16] font-medium">
                      {programLookup.get(activeFile.linkedProgramId)}
                    </dd>
                  </div>
                )}
                {activeFile.description && (
                  <div>
                    <dt className="text-[#52635A] mb-0.5">Keterangan</dt>
                    <dd className="text-[#111C16] leading-relaxed">{activeFile.description}</dd>
                  </div>
                )}
              </dl>

              <div className="p-4 border-t border-[#E0E6E2] bg-[#FAFBF9] flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerFileDownload(activeFile.url, activeFile.fileName)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Unduh File Foto
                </button>
                {activeFile.canDelete && activeFile.reportId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteReportFile(activeFile)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function sourceTypeLabel(type: ArchiveFileItem['sourceType']): string {
  switch (type) {
    case 'progress':
      return 'Laporan Progress';
    case 'hasil':
      return 'Laporan Hasil';
    case 'absensi-masuk':
      return 'Absensi Masuk';
    case 'absensi-pulang':
      return 'Absensi Pulang';
  }
}
