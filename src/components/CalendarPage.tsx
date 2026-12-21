import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FolderArchive } from 'lucide-react';
import type { AppPage, AttendanceRecord, WorkReport } from '../lib/types';
import {
  buildMonthGrid,
  formatDateKeyLong,
  formatDuration,
  getJakartaParts,
  getMonthTitle,
} from '../lib/dateUtils';
import { triggerFileDownload } from '../lib/photoUpload';

interface CalendarPageProps {
  records: AttendanceRecord[];
  reports: WorkReport[];
  onNavigate: (page: AppPage) => void;
}

const WEEKDAYS_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function CalendarPage({ records, reports, onNavigate }: CalendarPageProps) {
  const today = useMemo(() => getJakartaParts(), []);
  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.monthIndex);
  const [selectedDateKey, setSelectedDateKey] = useState(today.dateKey);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const attendanceByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const rec of records) {
      const list = map.get(rec.dateKey) || [];
      list.push(rec);
      map.set(rec.dateKey, list);
    }
    return map;
  }, [records]);

  const reportsByDate = useMemo(() => {
    const map = new Map<string, WorkReport[]>();
    for (const rep of reports) {
      const list = map.get(rep.workDate) || [];
      list.push(rep);
      map.set(rep.workDate, list);
    }
    return map;
  }, [reports]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.year);
    setViewMonth(today.monthIndex);
    setSelectedDateKey(today.dateKey);
  };

  const selectedAttendances = attendanceByDate.get(selectedDateKey) || [];
  const selectedReports = reportsByDate.get(selectedDateKey) || [];

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthCompleteCount = records.filter(
    (r) => r.dateKey.startsWith(monthPrefix) && r.status === 'completed'
  ).length;
  const monthInProgressCount = records.filter(
    (r) => r.dateKey.startsWith(monthPrefix) && r.status === 'in_progress'
  ).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E0E6E2] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#111C16]">
            Kalender Absensi &amp; Foto Harian
          </h1>
          <p className="text-sm text-[#52635A] mt-0.5">
            Pilih tanggal untuk memeriksa jam masuk, jam pulang, dan bukti foto absensi
          </p>
        </div>
        <div className="text-xs text-[#52635A] font-mono tabular-nums flex items-center gap-3 shrink-0">
          <span>Lengkap: <strong className="text-[#0D4A32]">{monthCompleteCount}</strong></span>
          <span aria-hidden="true">·</span>
          <span>Berjalan: <strong className="text-[#9E7B3B]">{monthInProgressCount}</strong></span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <section className="xl:col-span-7 bg-white border border-[#E0E6E2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E0E6E2] flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#111C16]">
              {getMonthTitle(viewYear, viewMonth)}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 text-xs font-semibold text-[#0D4A32] hover:bg-[#EBF3EF] rounded-lg transition-colors whitespace-nowrap"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Bulan sebelumnya"
                className="p-2 text-[#52635A] hover:text-[#111C16] hover:bg-[#F6F8F6] rounded-lg transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Bulan berikutnya"
                className="p-2 text-[#52635A] hover:text-[#111C16] hover:bg-[#F6F8F6] rounded-lg transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-[#E0E6E2] bg-[#FAFBF9]">
            {WEEKDAYS_SHORT.map((d) => (
              <div
                key={d}
                className="py-2.5 text-center text-xs font-semibold text-[#52635A]"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#EDF1EE]">
            {cells.map((cell) => {
              const dayAtt = attendanceByDate.get(cell.dateKey) || [];
              const dayRep = reportsByDate.get(cell.dateKey) || [];
              const hasComplete = dayAtt.some((a) => a.status === 'completed');
              const hasInProgress = dayAtt.some((a) => a.status === 'in_progress');
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === today.dateKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`min-h-[84px] sm:min-h-[96px] p-2 text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'bg-[#EBF3EF]'
                      : cell.inCurrentMonth
                      ? 'bg-white hover:bg-[#FAFBF9]'
                      : 'bg-[#FAFBF9] text-[#9AA8A0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        isToday
                          ? 'text-white bg-[#0D4A32] rounded px-1.5 py-0.5'
                          : cell.inCurrentMonth
                          ? 'text-[#111C16]'
                          : 'text-[#9AA8A0]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {dayRep.length > 0 && (
                      <span className="text-[10px] font-mono text-[#52635A]">
                        {dayRep.length} foto
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 mt-1 w-full">
                    {hasComplete && (
                      <div className="text-[10px] font-semibold text-[#0D4A32] truncate">
                        Masuk &amp; Pulang
                      </div>
                    )}
                    {!hasComplete && hasInProgress && (
                      <div className="text-[10px] font-semibold text-[#9E7B3B] truncate">
                        Sudah Masuk
                      </div>
                    )}
                    {dayAtt[0]?.clockInTime && (
                      <div className="text-[10px] font-mono tabular-nums text-[#52635A] truncate">
                        {dayAtt[0].clockInTime}
                        {dayAtt[0].clockOutTime ? `–${dayAtt[0].clockOutTime}` : ''}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Date Detail Panel */}
        <aside className="xl:col-span-5 bg-white border border-[#E0E6E2] rounded-xl p-6 space-y-5">
          <div className="border-b border-[#E0E6E2] pb-3.5">
            <div className="text-xs text-[#52635A] font-medium">Rincian Tanggal Terpilih</div>
            <h3 className="text-base font-bold text-[#111C16] mt-0.5">
              {formatDateKeyLong(selectedDateKey)}
            </h3>
          </div>

          {selectedAttendances.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-[#52635A]">
                Tidak ada catatan absensi masuk atau pulang pada tanggal ini.
              </p>
              {selectedDateKey === today.dateKey && (
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="inline-flex items-center px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors"
                >
                  Catat Absensi Hari Ini
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {selectedAttendances.map((rec) => (
                <div key={rec.id} className="space-y-3 pb-4 border-b border-[#EDF1EE] last:border-b-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[#111C16]">{rec.userName}</div>
                      <div className="text-xs text-[#52635A]">{rec.shift}</div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#52635A] text-right">
                      {rec.status === 'completed'
                        ? formatDuration(rec.clockInTimestamp, rec.clockOutTimestamp)
                        : 'Sedang bertugas'}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="border border-[#E0E6E2] rounded-lg overflow-hidden">
                      <img
                        src={rec.clockInPhotoUrl}
                        alt={`Foto masuk ${rec.dateKey}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-36 object-cover bg-[#F6F8F6]"
                      />
                      <div className="p-2.5 border-t border-[#E0E6E2] bg-[#FAFBF9]">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#0D4A32]">Masuk</span>
                          <span className="font-mono tabular-nums text-[#111C16]">
                            {rec.clockInTime} WIB
                          </span>
                        </div>
                        {rec.clockInNote && (
                          <p className="text-[11px] text-[#52635A] mt-1 line-clamp-2">
                            {rec.clockInNote}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileDownload(rec.clockInPhotoUrl, rec.clockInFileName)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D4A32] hover:underline mt-1.5"
                        >
                          <Download className="w-3 h-3" />
                          Unduh
                        </button>
                      </div>
                    </div>

                    <div className="border border-[#E0E6E2] rounded-lg overflow-hidden flex flex-col">
                      {rec.clockOutPhotoUrl ? (
                        <>
                          <img
                            src={rec.clockOutPhotoUrl}
                            alt={`Foto pulang ${rec.dateKey}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-36 object-cover bg-[#F6F8F6]"
                          />
                          <div className="p-2.5 border-t border-[#E0E6E2] bg-[#FAFBF9] flex-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-[#9E7B3B]">Pulang</span>
                              <span className="font-mono tabular-nums text-[#111C16]">
                                {rec.clockOutTime} WIB
                              </span>
                            </div>
                            {rec.clockOutNote && (
                              <p className="text-[11px] text-[#52635A] mt-1 line-clamp-2">
                                {rec.clockOutNote}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                triggerFileDownload(rec.clockOutPhotoUrl, rec.clockOutFileName)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D4A32] hover:underline mt-1.5"
                            >
                              <Download className="w-3 h-3" />
                              Unduh
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex-1 min-h-[144px] p-4 flex items-center justify-center text-center bg-[#FAFBF9]">
                          <span className="text-xs text-[#52635A]">Belum absen pulang</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Photo Reports submitted on selected date */}
          <div className="pt-4 border-t border-[#E0E6E2] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111C16]">
                <FolderArchive className="w-3.5 h-3.5 text-[#0D4A32]" />
                Laporan Foto pada Tanggal Ini ({selectedReports.length})
              </div>
              <button
                type="button"
                onClick={() => onNavigate('archive')}
                className="text-xs font-semibold text-[#0D4A32] hover:underline"
              >
                Semua Arsip
              </button>
            </div>

            {selectedReports.length === 0 ? (
              <p className="text-xs text-[#52635A]">
                Tidak ada foto laporan progress maupun hasil pada tanggal ini.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {selectedReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="border border-[#E0E6E2] rounded-lg overflow-hidden bg-[#FAFBF9]"
                  >
                    <img
                      src={rep.photoUrl}
                      alt={rep.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-2">
                      <div className="text-[11px] font-semibold text-[#111C16] truncate">
                        {rep.title}
                      </div>
                      <div className="text-[10px] text-[#52635A]">
                        {rep.reportType === 'progress' ? 'Progress' : 'Hasil'} · {rep.workTime}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
