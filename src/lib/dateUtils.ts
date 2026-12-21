const TIMEZONE = 'Asia/Jakarta';

const DAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getJakartaParts(date: Date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const hour = map.hour === '24' ? '00' : map.hour;
  const dateKey = `${map.year}-${map.month}-${map.day}`;
  const timeShort = `${hour}:${map.minute}`;
  const timeFull = `${hour}:${map.minute}:${map.second}`;

  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    weekday: 'short',
  }).format(date);

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayIndex = weekdayMap[weekdayStr] ?? date.getDay();
  const dayName = DAY_NAMES_ID[dayIndex];
  const monthIndex = Number(map.month) - 1;
  const monthName = MONTH_NAMES_ID[monthIndex];

  return {
    dateKey,
    timeShort,
    timeFull,
    dayName,
    year: Number(map.year),
    monthIndex,
    monthName,
    day: Number(map.day),
    formattedLong: `${dayName}, ${Number(map.day)} ${monthName} ${map.year}`,
  };
}

export function formatDateKeyLong(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  const dayName = DAY_NAMES_ID[dt.getUTCDay()];
  const monthName = MONTH_NAMES_ID[m - 1] || '';
  return `${dayName}, ${d} ${monthName} ${y}`;
}

export function formatDateKeyShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const monthShort = (MONTH_NAMES_ID[m - 1] || '').slice(0, 3);
  return `${d} ${monthShort} ${y}`;
}

export function getDayNameFromDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 'Senin';
  const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  return DAY_NAMES_ID[dt.getUTCDay()];
}

export function getMonthTitle(year: number, monthIndex: number): string {
  return `${MONTH_NAMES_ID[monthIndex] || ''} ${year}`;
}

export function formatDuration(startMs: number, endMs: number): string {
  if (!startMs || !endMs || endMs <= startMs) return '—';
  const diffMinutes = Math.floor((endMs - startMs) / 60000);
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (hours === 0) return `${mins} menit`;
  return `${hours} jam ${mins} menit`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface CalendarCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const jsWeekday = firstDay.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsWeekday + 6) % 7; // 0=Mon..6=Sun

  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

  const cells: CalendarCell[] = [];

  for (let i = mondayOffset - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, monthIndex - 1, dayNum));
    cells.push({
      dateKey: `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`,
      dayNumber: dayNum,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateKey: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      inCurrentMonth: true,
    });
  }

  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let d = 1; d <= remaining; d++) {
    const nextDate = new Date(Date.UTC(year, monthIndex + 1, d));
    cells.push({
      dateKey: `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      inCurrentMonth: false,
    });
  }

  return cells;
}

export function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}
