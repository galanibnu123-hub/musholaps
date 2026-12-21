import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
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
  PLAN_SCHEDULE_OPTIONS,
  PRIORITY_OPTIONS,
  type ChecklistItem,
  type PlanSchedule,
  type UserProfile,
  type WorkCategory,
  type WorkPlan,
  type WorkPlanStatus,
  type WorkPriority,
} from '../lib/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateKeyShort, getJakartaParts } from '../lib/dateUtils';
import { BLUEPRINT_LIMITS, clampPercent, clampString } from '../lib/validation';

interface WorkPlansPageProps {
  profile: UserProfile;
  isAdmin: boolean;
  plans: WorkPlan[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_LOCATION = 'Area Utama Mushola Padalarang';

export function WorkPlansPage({
  profile,
  isAdmin,
  plans,
  onRefresh,
}: WorkPlansPageProps) {
  const todayKey = useMemo(() => getJakartaParts().dateKey, []);

  const [filterStatus, setFilterStatus] = useState<'semua' | WorkPlanStatus>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WorkCategory>('Kebersihan');
  const [priority, setPriority] = useState<WorkPriority>('Tinggi');
  const [scheduleType, setScheduleType] = useState<PlanSchedule>('Harian');
  const [targetDate, setTargetDate] = useState(todayKey);
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [description, setDescription] = useState('');
  const [stepDraft, setStepDraft] = useState('');
  const [steps, setSteps] = useState<ChecklistItem[]>([
    { id: 'step-1', text: 'Persiapan alat dan pengecekan area awal', done: false },
    { id: 'step-2', text: 'Pelaksanaan pekerjaan sesuai standar kebersihan APS', done: false },
    { id: 'step-3', text: 'Dokumentasi foto hasil kerja & verifikasi akhir', done: false },
  ]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      if (filterStatus !== 'semua' && p.status !== filterStatus) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q) &&
        !p.location.toLowerCase().includes(q) &&
        !p.picName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [plans, filterStatus, searchQuery]);

  const addDraftStep = () => {
    const cleaned = clampString(stepDraft, BLUEPRINT_LIMITS.checklistText);
    if (!cleaned) return;
    if (steps.length >= BLUEPRINT_LIMITS.checklistMaxItems) {
      setErrorMsg(`Maksimal ${BLUEPRINT_LIMITS.checklistMaxItems} langkah kerja per rencana.`);
      return;
    }
    setSteps((prev) => [
      ...prev,
      { id: `step-${Date.now().toString(36)}-${prev.length}`, text: cleaned, done: false },
    ]);
    setStepDraft('');
    setErrorMsg('');
  };

  const removeDraftStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const resetForm = () => {
    setTitle('');
    setCategory('Kebersihan');
    setPriority('Tinggi');
    setScheduleType('Harian');
    setTargetDate(todayKey);
    setLocation(DEFAULT_LOCATION);
    setDescription('');
    setStepDraft('');
    setSteps([
      { id: 'step-1', text: 'Persiapan alat dan pengecekan area awal', done: false },
      { id: 'step-2', text: 'Pelaksanaan pekerjaan sesuai standar kebersihan APS', done: false },
      { id: 'step-3', text: 'Dokumentasi foto hasil kerja & verifikasi akhir', done: false },
    ]);
    setErrorMsg('');
    setShowForm(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanedTitle = clampString(title, BLUEPRINT_LIMITS.title);
    const cleanedLocation = clampString(location, BLUEPRINT_LIMITS.location);

    if (cleanedTitle.length < 2) {
      setErrorMsg('Judul rencana kerja minimal 2 karakter.');
      return;
    }
    if (!cleanedLocation) {
      setErrorMsg('Lokasi pekerjaan wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'workPlans'), {
        userId: profile.uid,
        picName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayName),
        title: cleanedTitle,
        category,
        priority,
        scheduleType,
        targetDate,
        location: cleanedLocation,
        description: clampString(description, BLUEPRINT_LIMITS.description),
        checklistSummary: steps.slice(0, BLUEPRINT_LIMITS.checklistMaxItems).map((item) => ({
          id: clampString(item.id, 64),
          text: clampString(item.text, BLUEPRINT_LIMITS.checklistText),
          done: Boolean(item.done),
        })),
        progressPercent: 0,
        status: 'rencana' as WorkPlanStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      resetForm();
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workPlans');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChecklist = async (plan: WorkPlan, itemId: string) => {
    if (plan.status === 'selesai' && !isAdmin) return;
    const nextList = plan.checklistSummary.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const doneCount = nextList.filter((i) => i.done).length;
    const progressPercent =
      nextList.length === 0 ? plan.progressPercent : clampPercent((doneCount / nextList.length) * 100);
    const nextStatus: WorkPlanStatus =
      progressPercent === 100 ? 'selesai' : doneCount > 0 ? 'berjalan' : 'rencana';

    try {
      await updateDoc(doc(db, 'workPlans', plan.id), {
        checklistSummary: nextList,
        progressPercent,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workPlans/${plan.id}`);
    }
  };

  const handleStatusChange = async (plan: WorkPlan, status: WorkPlanStatus) => {
    if (plan.status === 'selesai' && !isAdmin) return;
    const nextProgress =
      status === 'selesai' ? 100 : status === 'rencana' ? 0 : Math.max(plan.progressPercent, 25);
    try {
      await updateDoc(doc(db, 'workPlans', plan.id), {
        status,
        progressPercent: nextProgress,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workPlans/${plan.id}`);
    }
  };

  const handleDelete = async (plan: WorkPlan) => {
    try {
      await deleteDoc(doc(db, 'workPlans', plan.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workPlans/${plan.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">Rencana Kerja Terstruktur</h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            Susun target pekerjaan harian, mingguan, dan bulanan beserta checklist tahapan
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Tutup Formulir' : 'Tambah Rencana Kerja'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-5"
        >
          <h2 className="text-base font-semibold text-[#111C16] border-b border-[#E0E6E2] pb-3">
            Buat Rencana Kerja Baru
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Judul Rencana Kerja
              </label>
              <input
                type="text"
                value={title}
                maxLength={BLUEPRINT_LIMITS.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Mis. Deep cleaning karpet saf sholat & penyemprotan pengharum"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">Prioritas</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as WorkPriority)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1.5">Jadwal</label>
                <select
                  value={scheduleType}
                  onChange={(e) => setScheduleType(e.target.value as PlanSchedule)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] bg-white focus:outline-none focus:border-[#0D4A32]"
                >
                  {PLAN_SCHEDULE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Tanggal Target
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Lokasi / Zona
              </label>
              <input
                type="text"
                value={location}
                maxLength={BLUEPRINT_LIMITS.location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Mis. Ruang Wudhu Pria, Area Karpet Utama"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Uraian &amp; Standar Kerja
              </label>
              <textarea
                rows={2}
                value={description}
                maxLength={BLUEPRINT_LIMITS.description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan rincian teknis pelaksanaan atau catatan khusus bagi shift berikutnya."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32] resize-none"
              />
            </div>
          </div>

          {/* Checklist Builder */}
          <div className="space-y-3 pt-2 border-t border-[#EDF1EE]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#111C16]">
                Checklist Tahapan Kerja ({steps.length}/{BLUEPRINT_LIMITS.checklistMaxItems})
              </label>
            </div>

            <div className="space-y-2">
              {steps.map((st, idx) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#FAFBF9] border border-[#E0E6E2] text-sm"
                >
                  <span className="text-[#111C16] truncate">
                    <span className="font-mono text-xs text-[#52635A] mr-2">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    {st.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeDraftStep(st.id)}
                    className="text-[#52635A] hover:text-red-700 p-1 shrink-0"
                    aria-label="Hapus langkah"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={stepDraft}
                maxLength={BLUEPRINT_LIMITS.checklistText}
                onChange={(e) => setStepDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraftStep();
                  }
                }}
                placeholder="Tambahkan langkah kerja baru..."
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
              <button
                type="button"
                onClick={addDraftStep}
                className="px-4 py-2 text-xs font-semibold bg-[#EBF3EF] text-[#0D4A32] hover:bg-[#dcebe3] rounded-lg transition-colors whitespace-nowrap"
              >
                Tambah Langkah
              </button>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-700 font-medium">{errorMsg}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-xs font-semibold text-[#52635A] hover:text-[#111C16] rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] disabled:opacity-60 transition-colors"
            >
              {saving ? 'Menyimpan...' : 'Simpan Rencana Kerja'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EBF0EC] rounded-lg w-fit">
          {(['semua', 'rencana', 'berjalan', 'selesai'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap capitalize ${
                filterStatus === st
                  ? 'bg-white text-[#111C16] shadow-xs'
                  : 'text-[#52635A] hover:text-[#111C16]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#52635A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, kategori, atau lokasi..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
          />
        </div>
      </div>

      {/* Plans List */}
      {filteredPlans.length === 0 ? (
        <div className="bg-white border border-[#E0E6E2] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#52635A]">
            {plans.length === 0
              ? 'Belum ada rencana kerja terstruktur. Tambahkan rencana kerja pertama Anda.'
              : 'Tidak ada rencana kerja yang sesuai filter saat ini.'}
          </p>
          {plans.length === 0 && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322]"
            >
              <Plus className="w-4 h-4" />
              Buat Rencana Kerja
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredPlans.map((plan) => {
            const locked = plan.status === 'selesai' && !isAdmin;
            return (
              <article
                key={plan.id}
                className="bg-white border border-[#E0E6E2] rounded-xl p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-[#52635A] flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="font-medium text-[#0D4A32]">{plan.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plan.scheduleType}</span>
                      <span aria-hidden="true">·</span>
                      <span>Prioritas {plan.priority}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#111C16] leading-snug">
                      {plan.title}
                    </h3>
                    <div className="text-xs text-[#52635A] mt-1 font-mono tabular-nums">
                      Target: {formatDateKeyShort(plan.targetDate)} · {plan.location}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold font-mono tabular-nums text-[#0D4A32]">
                      {plan.progressPercent}%
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="h-1.5 bg-[#EBF0EC] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0D4A32] transition-all duration-300"
                    style={{ width: `${plan.progressPercent}%` }}
                  />
                </div>

                {plan.description && (
                  <p className="text-xs text-[#52635A] leading-relaxed">{plan.description}</p>
                )}

                {plan.checklistSummary.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#EDF1EE]">
                    {plan.checklistSummary.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={locked}
                        onClick={() => handleToggleChecklist(plan, item.id)}
                        className="w-full flex items-start gap-2.5 text-left py-1 text-xs rounded hover:bg-[#FAFBF9] disabled:opacity-75 disabled:cursor-default transition-colors"
                      >
                        {item.done ? (
                          <CheckSquare className="w-4 h-4 text-[#0D4A32] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[#7D8F85] shrink-0 mt-0.5" />
                        )}
                        <span
                          className={
                            item.done ? 'line-through text-[#7D8F85]' : 'text-[#111C16]'
                          }
                        >
                          {item.text}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="pt-3 mt-auto border-t border-[#EDF1EE] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={plan.status}
                      disabled={locked}
                      onChange={(e) => handleStatusChange(plan, e.target.value as WorkPlanStatus)}
                      className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#D4DDD7] bg-white disabled:opacity-60 focus:outline-none focus:border-[#0D4A32]"
                    >
                      <option value="rencana">Rencana</option>
                      <option value="berjalan">Berjalan</option>
                      <option value="selesai">Selesai</option>
                    </select>
                    {locked && (
                      <span className="text-[11px] text-[#52635A]">Terkunci</span>
                    )}
                  </div>

                  {(isAdmin || plan.userId === profile.uid) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(plan)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
