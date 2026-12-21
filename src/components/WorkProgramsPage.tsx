import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CATEGORY_OPTIONS,
  PROGRAM_PERIOD_OPTIONS,
  type ProgramPeriod,
  type UserProfile,
  type WorkCategory,
  type WorkProgram,
  type WorkProgramStatus,
} from '../lib/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateKeyShort, getJakartaParts } from '../lib/dateUtils';
import {
  BLUEPRINT_LIMITS,
  clampPercent,
  clampString,
  sanitizeProgramCode,
} from '../lib/validation';

interface WorkProgramsPageProps {
  profile: UserProfile;
  isAdmin: boolean;
  programs: WorkProgram[];
  onRefresh: () => Promise<void>;
}

export function WorkProgramsPage({
  profile,
  isAdmin,
  programs,
  onRefresh,
}: WorkProgramsPageProps) {
  const today = useMemo(() => getJakartaParts(), []);
  const yearStart = `${today.year}-01-01`;
  const yearEnd = `${today.year}-12-31`;

  const [periodFilter, setPeriodFilter] = useState<'Semua' | ProgramPeriod>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Form fields
  const [code, setCode] = useState(`PRG-${String(programs.length + 1).padStart(3, '0')}`);
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState<ProgramPeriod>('Bulanan');
  const [category, setCategory] = useState<WorkCategory>('Kebersihan');
  const [objective, setObjective] = useState('');
  const [targetMetric, setTargetMetric] = useState('');
  const [scheduleLabel, setScheduleLabel] = useState('');
  const [startDate, setStartDate] = useState(today.dateKey);
  const [endDate, setEndDate] = useState(yearEnd);
  const [saving, setSaving] = useState(false);
  const [loadingStarter, setLoadingStarter] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programs.filter((p) => {
      if (periodFilter !== 'Semua' && p.period !== periodFilter) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.code.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q) &&
        !p.objective.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [programs, periodFilter, searchQuery]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanCode = sanitizeProgramCode(code);
    const cleanTitle = clampString(title, BLUEPRINT_LIMITS.title);
    const cleanObjective = clampString(objective, BLUEPRINT_LIMITS.objective);
    const cleanTarget = clampString(targetMetric, BLUEPRINT_LIMITS.targetMetric);
    const cleanSchedule = clampString(scheduleLabel, BLUEPRINT_LIMITS.scheduleLabel);

    if (cleanCode.length < 2 || cleanTitle.length < 2 || cleanObjective.length < 2 || !cleanTarget || !cleanSchedule) {
      setErrorMsg('Kode, judul, tujuan, target capaian, dan jadwal wajib dilengkapi.');
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'workPrograms'), {
        userId: profile.uid,
        code: cleanCode,
        title: cleanTitle,
        period,
        category,
        objective: cleanObjective,
        targetMetric: cleanTarget,
        scheduleLabel: cleanSchedule,
        picName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayName),
        startDate,
        endDate,
        progressPercent: 0,
        status: 'aktif' as WorkProgramStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setObjective('');
      setTargetMetric('');
      setScheduleLabel('');
      setCode(`PRG-${String(programs.length + 2).padStart(3, '0')}`);
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workPrograms');
    } finally {
      setSaving(false);
    }
  };

  // Explicit user-initiated starter program template creation (never auto-seeded)
  const handleLoadStandardTemplates = async () => {
    setLoadingStarter(true);
    setErrorMsg('');
    const templates: Array<{
      code: string;
      title: string;
      period: ProgramPeriod;
      category: WorkCategory;
      objective: string;
      targetMetric: string;
      scheduleLabel: string;
      startDate: string;
      endDate: string;
    }> = [
      {
        code: 'PRG-001',
        title: 'Sanitasi & Vakum Karpet Saf Sholat Harian',
        period: 'Harian',
        category: 'Kebersihan',
        objective: 'Menjaga kebersihan, keharuman, dan kenyamanan seluruh saf sholat Mushola KCIC Padalarang bagi penumpang kereta cepat.',
        targetMetric: '3 kali pemeriksaan & pembersihan per hari (Pagi, Siang, Malam)',
        scheduleLabel: 'Setiap hari pukul 06.30, 12.30, 18.30 WIB',
        startDate: yearStart,
        endDate: yearEnd,
      },
      {
        code: 'PRG-002',
        title: 'Perawatan Area Wudhu & Pengendalian Kerak Air',
        period: 'Mingguan',
        category: 'Pemeliharaan',
        objective: 'Memastikan lantai wudhu tidak licin, kran berfungsi normal, saluran pembuangan lancar, dan higienis.',
        targetMetric: '100% kran aktif & lantai bebas lumut setiap pekan',
        scheduleLabel: 'Setiap hari Kamis malam',
        startDate: yearStart,
        endDate: yearEnd,
      },
      {
        code: 'PRG-003',
        title: 'Laundry Mukena, Sarung & Sajadah Cadangan',
        period: 'Bulanan',
        category: 'Perlengkapan',
        objective: 'Menjamin perlengkapan ibadah selalu bersih, wangi, tersusun rapi, dan layak digunakan jamaah.',
        targetMetric: '2 siklus pencucian & penyortiran perlengkapan per bulan',
        scheduleLabel: 'Minggu ke-2 dan ke-4 setiap bulan',
        startDate: yearStart,
        endDate: yearEnd,
      },
      {
        code: 'PRG-004',
        title: 'Pengecekan AC, Penerangan & Jam Waktu Sholat Digital',
        period: 'Triwulan',
        category: 'Kenyamanan Jamaah',
        objective: 'Menjaga suhu ruang sejuk stabil, lampu downlight/indirect menyala penuh, serta jadwal adzan digital akurat.',
        targetMetric: 'Zero downtime HVAC & pencahayaan 100% optimal',
        scheduleLabel: 'Awal bulan Maret, Juni, September, Desember',
        startDate: yearStart,
        endDate: yearEnd,
      },
    ];

    try {
      for (const tpl of templates) {
        await addDoc(collection(db, 'workPrograms'), {
          userId: profile.uid,
          code: tpl.code,
          title: tpl.title,
          period: tpl.period,
          category: tpl.category,
          objective: tpl.objective,
          targetMetric: tpl.targetMetric,
          scheduleLabel: tpl.scheduleLabel,
          picName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayName),
          startDate: tpl.startDate,
          endDate: tpl.endDate,
          progressPercent: 0,
          status: 'aktif' as WorkProgramStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workPrograms');
    } finally {
      setLoadingStarter(false);
    }
  };

  const handleUpdateProgress = async (program: WorkProgram, nextPercent: number) => {
    if (program.status === 'selesai' && !isAdmin) return;
    const clamped = clampPercent(nextPercent);
    try {
      await updateDoc(doc(db, 'workPrograms', program.id), {
        progressPercent: clamped,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workPrograms/${program.id}`);
    }
  };

  const handleUpdateStatus = async (program: WorkProgram, status: WorkProgramStatus) => {
    if (program.status === 'selesai' && !isAdmin) return;
    try {
      await updateDoc(doc(db, 'workPrograms', program.id), {
        status,
        progressPercent: status === 'selesai' ? 100 : program.progressPercent,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workPrograms/${program.id}`);
    }
  };

  const handleDelete = async (program: WorkProgram) => {
    try {
      await deleteDoc(doc(db, 'workPrograms', program.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workPrograms/${program.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">Program Kerja Terstruktur</h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            Matriks program operasional Mushola KCIC Padalarang dari periode harian hingga tahunan
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {programs.length === 0 && (
            <button
              type="button"
              disabled={loadingStarter}
              onClick={handleLoadStandardTemplates}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#F7F2E7] text-[#805F22] border border-[#E3D3AF] rounded-lg hover:bg-[#efe6d2] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {loadingStarter ? 'Memuat...' : 'Gunakan Template Standar'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors whitespace-nowrap"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Tutup Formulir' : 'Tambah Program'}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#111C16] border-b border-[#E0E6E2] pb-3">
            Formulir Program Kerja Baru
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Kode Program
              </label>
              <input
                type="text"
                value={code}
                maxLength={BLUEPRINT_LIMITS.programCode}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PRG-001"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Nama Program Kerja
              </label>
              <input
                type="text"
                value={title}
                maxLength={BLUEPRINT_LIMITS.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Mis. Sanitasi & Vakum Karpet Saf Sholat Harian"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">Periode</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as ProgramPeriod)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
              >
                {PROGRAM_PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">Kategori</label>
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
                Jadwal Pelaksanaan
              </label>
              <input
                type="text"
                value={scheduleLabel}
                maxLength={BLUEPRINT_LIMITS.scheduleLabel}
                onChange={(e) => setScheduleLabel(e.target.value)}
                placeholder="Mis. Setiap hari Kamis malam"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Tujuan Program
              </label>
              <textarea
                rows={2}
                value={objective}
                maxLength={BLUEPRINT_LIMITS.objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Jelaskan sasaran kenyamanan jamaah atau standar operasional yang ingin dicapai."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32] resize-none"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Indikator Target Capaian (KPI)
              </label>
              <input
                type="text"
                value={targetMetric}
                maxLength={BLUEPRINT_LIMITS.targetMetric}
                onChange={(e) => setTargetMetric(e.target.value)}
                placeholder="Mis. 100% area bersih & terdokumentasi foto progress/hasil setiap shift"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Tanggal Selesai
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-700 font-medium">{errorMsg}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-semibold text-[#52635A] hover:text-[#111C16] rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Program Kerja'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EBF0EC] rounded-lg overflow-x-auto max-w-full">
          {(['Semua', ...PROGRAM_PERIOD_OPTIONS] as const).map((per) => (
            <button
              key={per}
              type="button"
              onClick={() => setPeriodFilter(per)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                periodFilter === per
                  ? 'bg-white text-[#111C16] shadow-xs'
                  : 'text-[#52635A] hover:text-[#111C16]'
              }`}
            >
              {per}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#52635A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode atau nama program..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
          />
        </div>
      </div>

      {/* Structured Program Table */}
      {filteredPrograms.length === 0 ? (
        <div className="bg-white border border-[#E0E6E2] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#52635A]">
            {programs.length === 0
              ? 'Belum ada program kerja terstruktur. Gunakan template standar Mushola KCIC Padalarang atau buat program baru.'
              : 'Tidak ada program kerja sesuai filter.'}
          </p>
          {programs.length === 0 && (
            <button
              type="button"
              disabled={loadingStarter}
              onClick={handleLoadStandardTemplates}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322]"
            >
              <Sparkles className="w-4 h-4" />
              Muat 4 Program Standar
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E0E6E2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E0E6E2] bg-[#FAFBF9] text-xs font-semibold text-[#52635A]">
                  <th className="py-3 px-5 whitespace-nowrap">Kode</th>
                  <th className="py-3 px-4 min-w-[240px]">Program &amp; Tujuan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Periode &amp; Jadwal</th>
                  <th className="py-3 px-4 min-w-[180px]">Target Capaian</th>
                  <th className="py-3 px-4 whitespace-nowrap">Capaian (%)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EE] text-sm align-top">
                {filteredPrograms.map((prg) => {
                  const locked = prg.status === 'selesai' && !isAdmin;
                  return (
                    <tr key={prg.id} className="hover:bg-[#FAFBF9] transition-colors">
                      <td className="py-4 px-5 font-mono text-xs font-semibold text-[#0D4A32] whitespace-nowrap">
                        {prg.code}
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-semibold text-[#111C16]">{prg.title}</div>
                        <div className="text-xs text-[#52635A] mt-1 leading-relaxed">
                          {prg.objective}
                        </div>
                        <div className="text-[11px] text-[#7D8F85] mt-1">
                          {prg.category} · PIC: {prg.picName}
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-[#111C16]">{prg.period}</div>
                        <div className="text-xs text-[#52635A] mt-0.5">{prg.scheduleLabel}</div>
                        <div className="text-[11px] font-mono tabular-nums text-[#7D8F85] mt-1">
                          {formatDateKeyShort(prg.startDate)} – {formatDateKeyShort(prg.endDate)}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs text-[#111C16] leading-relaxed">
                        {prg.targetMetric}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            disabled={locked}
                            value={prg.progressPercent}
                            onChange={(e) =>
                              handleUpdateProgress(prg, Number(e.target.value))
                            }
                            className="w-20 accent-[#0D4A32] disabled:opacity-50"
                            aria-label={`Capaian ${prg.title}`}
                          />
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#0D4A32] w-9 text-right">
                            {prg.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <select
                          value={prg.status}
                          disabled={locked}
                          onChange={(e) =>
                            handleUpdateStatus(prg, e.target.value as WorkProgramStatus)
                          }
                          className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#D4DDD7] bg-white disabled:opacity-60 focus:outline-none focus:border-[#0D4A32]"
                        >
                          <option value="aktif">Aktif</option>
                          <option value="evaluasi">Evaluasi</option>
                          <option value="selesai">Selesai</option>
                        </select>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        {(isAdmin || prg.userId === profile.uid) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(prg)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors"
                            aria-label={`Hapus ${prg.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
