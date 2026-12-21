import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Camera,
  ClipboardList,
  FolderArchive,
  Upload,
} from 'lucide-react';
import {
  HERO_MUSHOLA_IMAGE,
  type AppPage,
  type AttendanceRecord,
  type UserProfile,
  type WorkPlan,
  type WorkProgram,
  type WorkReport,
} from '../lib/types';
import {
  formatDateKeyShort,
  formatDuration,
  getJakartaParts,
  getMonthKey,
} from '../lib/dateUtils';
import { ApsLogo } from './ApsLogo';

interface OverviewPageProps {
  profile: UserProfile;
  attendanceRecords: AttendanceRecord[];
  workPlans: WorkPlan[];
  workPrograms: WorkProgram[];
  workReports: WorkReport[];
  onNavigate: (page: AppPage) => void;
}

export function OverviewPage({
  profile,
  attendanceRecords,
  workPlans,
  workPrograms,
  workReports,
  onNavigate,
}: OverviewPageProps) {
  const [nowParts, setNowParts] = useState(() => getJakartaParts());

  useEffect(() => {
    const id = window.setInterval(() => setNowParts(getJakartaParts()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentMonthKey = getMonthKey(nowParts.dateKey);
  const todayAttendance = attendanceRecords.find(
    (r) => r.userId === profile.uid && r.dateKey === nowParts.dateKey
  );
  const monthlyAttendanceCount = attendanceRecords.filter(
    (r) => r.dateKey.startsWith(currentMonthKey)
  ).length;
  const activePlansCount = workPlans.filter((p) => p.status !== 'selesai').length;
  const activeProgramsCount = workPrograms.filter((p) => p.status !== 'selesai').length;
  const totalPhotosCount =
    workReports.length +
    attendanceRecords.filter((r) => Boolean(r.clockInPhotoUrl)).length +
    attendanceRecords.filter((r) => Boolean(r.clockOutPhotoUrl)).length;

  const recentPlans = workPlans.slice(0, 4);
  const recentReports = workReports.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Compact Hero Banner featuring the actual Mushola KCIC Padalarang photo */}
      <section className="relative rounded-xl overflow-hidden bg-[#082419] border border-[#0D4A32]/20">
        <img
          src={HERO_MUSHOLA_IMAGE}
          alt="Mushola KCIC Padalarang"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#072117]/92 via-[#072117]/78 to-[#072117]/48"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="mb-3">
              <ApsLogo variant="light" compact />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight mb-1.5">
              Selamat bertugas, {profile.displayName.split(' ')[0]}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              {profile.position} · {profile.unit} ·{' '}
              <span className="font-mono tabular-nums text-[#E3C27A]">
                {nowParts.formattedLong}
              </span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
            <div className="text-white font-mono tabular-nums text-2xl font-semibold tracking-tight">
              {nowParts.timeFull} <span className="text-sm font-normal text-white/70">WIB</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#D4A948] text-[#0E1E16] rounded-lg hover:bg-[#e1b857] transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                {!todayAttendance
                  ? 'Absensi Masuk Sekarang'
                  : todayAttendance.status === 'in_progress'
                  ? 'Catat Absensi Pulang'
                  : 'Lihat Absensi Hari Ini'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white/15 text-white border border-white/25 rounded-lg hover:bg-white/25 transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Unggah Laporan Foto
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E0E6E2] rounded-xl p-5">
          <div className="text-xs font-medium text-[#52635A] mb-2">
            Status Hari Ini
          </div>
          <div className="text-xl font-bold text-[#111C16] mb-1">
            {!todayAttendance
              ? 'Belum Absen'
              : todayAttendance.status === 'in_progress'
              ? 'Sedang Bertugas'
              : 'Hadir Lengkap'}
          </div>
          <div className="text-xs text-[#52635A] font-mono tabular-nums">
            {todayAttendance
              ? `Masuk ${todayAttendance.clockInTime}${
                  todayAttendance.clockOutTime ? ` · Pulang ${todayAttendance.clockOutTime}` : ''
                }`
              : 'Shift: ' + profile.defaultShift.split(' ')[0]}
          </div>
        </div>

        <div className="bg-white border border-[#E0E6E2] rounded-xl p-5">
          <div className="text-xs font-medium text-[#52635A] mb-2">
            Kehadiran Bulan Ini
          </div>
          <div className="text-xl font-bold text-[#111C16] font-mono tabular-nums mb-1">
            {monthlyAttendanceCount} hari
          </div>
          <div className="text-xs text-[#52635A]">
            {todayAttendance?.status === 'completed'
              ? `Durasi hari ini: ${formatDuration(
                  todayAttendance.clockInTimestamp,
                  todayAttendance.clockOutTimestamp
                )}`
              : `${nowParts.monthName} ${nowParts.year}`}
          </div>
        </div>

        <div className="bg-white border border-[#E0E6E2] rounded-xl p-5">
          <div className="text-xs font-medium text-[#52635A] mb-2">
            Rencana &amp; Program Aktif
          </div>
          <div className="text-xl font-bold text-[#111C16] font-mono tabular-nums mb-1">
            {activePlansCount} / {activeProgramsCount}
          </div>
          <div className="text-xs text-[#52635A]">
            Rencana kerja · Program kerja
          </div>
        </div>

        <div className="bg-white border border-[#E0E6E2] rounded-xl p-5">
          <div className="text-xs font-medium text-[#52635A] mb-2">
            Total Arsip Foto
          </div>
          <div className="text-xl font-bold text-[#111C16] font-mono tabular-nums mb-1">
            {totalPhotosCount} file
          </div>
          <div className="text-xs text-[#52635A]">
            {workReports.filter((r) => r.reportType === 'progress').length} progress ·{' '}
            {workReports.filter((r) => r.reportType === 'hasil').length} hasil
          </div>
        </div>
      </section>

      {/* Two-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Structured Work Plans */}
        <section className="bg-white border border-[#E0E6E2] rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-[#E0E6E2] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="w-4 h-4 text-[#0D4A32]" />
              <h2 className="text-sm font-semibold text-[#111C16]">
                Rencana Kerja Terstruktur
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('plans')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A32] hover:underline whitespace-nowrap"
            >
              Lihat Semua
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentPlans.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#52635A] mb-4">
                Belum ada rencana kerja yang dicatat. Mulai susun tugas harian atau mingguan.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('plans')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors"
              >
                Buat Rencana Kerja
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF1EE]">
              {recentPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#FAFBF9] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#111C16] truncate">
                      {plan.title}
                    </div>
                    <div className="text-xs text-[#52635A] mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>{plan.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plan.scheduleType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateKeyShort(plan.targetDate)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold text-[#0D4A32] tabular-nums">
                      {plan.progressPercent}%
                    </div>
                    <div className="text-[11px] text-[#52635A] capitalize">
                      {plan.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Latest Photo Reports */}
        <section className="bg-white border border-[#E0E6E2] rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-[#E0E6E2] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <FolderArchive className="w-4 h-4 text-[#0D4A32]" />
              <h2 className="text-sm font-semibold text-[#111C16]">
                Laporan Foto Terbaru
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('archive')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A32] hover:underline whitespace-nowrap"
            >
              Buka Arsip File
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentReports.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#52635A] mb-4">
                Belum ada foto laporan progress maupun hasil kerja yang diunggah.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors"
              >
                Unggah Foto Laporan
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF1EE]">
              {recentReports.map((report) => (
                <div
                  key={report.id}
                  onClick={() => onNavigate('archive')}
                  className="px-6 py-3.5 flex items-center gap-4 hover:bg-[#FAFBF9] transition-colors cursor-pointer"
                >
                  <img
                    src={report.photoUrl}
                    alt={report.title}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover border border-[#E0E6E2] shrink-0 bg-[#EBF3EF]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#111C16] truncate">
                      {report.title}
                    </div>
                    <div className="text-xs text-[#52635A] mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-[#0D4A32]">
                        {report.reportType === 'progress' ? 'Progress Kerja' : 'Hasil Kerja'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateKeyShort(report.workDate)} {report.workTime}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quick shortcut footer bar */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="bg-white border border-[#E0E6E2] hover:border-[#0D4A32]/40 rounded-xl p-5 text-left flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#EBF3EF] text-[#0D4A32] flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#111C16]">
                Kalender Absensi &amp; Foto
              </div>
              <div className="text-xs text-[#52635A]">
                Periksa tanggal masuk, pulang, dan bukti foto setiap hari
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#52635A] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('programs')}
          className="bg-white border border-[#E0E6E2] hover:border-[#0D4A32]/40 rounded-xl p-5 text-left flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#F7F2E7] text-[#9E7B3B] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#111C16]">
                Program Kerja Terstruktur
              </div>
              <div className="text-xs text-[#52635A]">
                Kelola program harian, mingguan, bulanan hingga tahunan
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#52635A] shrink-0" />
        </button>
      </section>
    </div>
  );
}
