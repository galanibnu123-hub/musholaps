import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { SHIFT_OPTIONS, type ShiftOption, type UserProfile } from '../lib/types';
import { BLUEPRINT_LIMITS, clampString } from '../lib/validation';

interface ProfileModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (data: {
    displayName: string;
    position: string;
    unit: string;
    defaultShift: ShiftOption;
    employeeId: string;
  }) => Promise<void>;
}

export function ProfileModal({ profile, onClose, onSave }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [position, setPosition] = useState(profile.position);
  const [unit, setUnit] = useState(profile.unit);
  const [defaultShift, setDefaultShift] = useState<ShiftOption>(profile.defaultShift);
  const [employeeId, setEmployeeId] = useState(profile.employeeId || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanedName = clampString(displayName, BLUEPRINT_LIMITS.displayName);
    const cleanedPosition = clampString(position, BLUEPRINT_LIMITS.position);
    const cleanedUnit = clampString(unit, BLUEPRINT_LIMITS.unit);

    if (!cleanedName || !cleanedPosition || !cleanedUnit) {
      setErrorMsg('Nama, jabatan, dan unit kerja wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        displayName: cleanedName,
        position: cleanedPosition,
        unit: cleanedUnit,
        defaultShift,
        employeeId: clampString(employeeId, BLUEPRINT_LIMITS.employeeId),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-[#E0E6E2] w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E0E6E2] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111C16]">Pengaturan Profil Petugas</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52635A] hover:text-[#111C16] rounded-lg hover:bg-[#F6F8F6]"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
              Nama Lengkap Petugas
            </label>
            <input
              type="text"
              value={displayName}
              maxLength={BLUEPRINT_LIMITS.displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
              Jabatan / Peran
            </label>
            <input
              type="text"
              value={position}
              maxLength={BLUEPRINT_LIMITS.position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
              Unit Penugasan
            </label>
            <input
              type="text"
              value={unit}
              maxLength={BLUEPRINT_LIMITS.unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                ID Pegawai (APS)
              </label>
              <input
                type="text"
                value={employeeId}
                maxLength={BLUEPRINT_LIMITS.employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="Mis. APS-PDL-01"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1.5">
                Shift Utama
              </label>
              <select
                value={defaultShift}
                onChange={(e) => setDefaultShift(e.target.value as ShiftOption)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD7] focus:outline-none focus:border-[#0D4A32] bg-white"
              >
                {SHIFT_OPTIONS.map((shift) => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-700 font-medium">{errorMsg}</p>}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#52635A] hover:text-[#111C16] rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] disabled:opacity-60 transition-colors"
            >
              {saving ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
