import type { Timestamp } from 'firebase/firestore';

export const HERO_MUSHOLA_IMAGE =
  '/assets/aistudio/WhatsApp_Image_2026-12-14_at_22.09.19_aba23308.jpeg';

export const SHIFT_OPTIONS = [
  'Pagi (06.00 - 14.00)',
  'Sore (14.00 - 22.00)',
  'Malam (22.00 - 06.00)',
  'Reguler (08.00 - 17.00)',
] as const;

export type ShiftOption = (typeof SHIFT_OPTIONS)[number];

export const CATEGORY_OPTIONS = [
  'Kebersihan',
  'Pemeliharaan',
  'Kenyamanan Jamaah',
  'Perlengkapan',
  'Pelayanan',
  'Administrasi',
] as const;

export type WorkCategory = (typeof CATEGORY_OPTIONS)[number];

export const PRIORITY_OPTIONS = ['Tinggi', 'Sedang', 'Rendah'] as const;
export type WorkPriority = (typeof PRIORITY_OPTIONS)[number];

export const PLAN_SCHEDULE_OPTIONS = ['Harian', 'Mingguan', 'Bulanan'] as const;
export type PlanSchedule = (typeof PLAN_SCHEDULE_OPTIONS)[number];

export const PROGRAM_PERIOD_OPTIONS = [
  'Harian',
  'Mingguan',
  'Bulanan',
  'Triwulan',
  'Tahunan',
] as const;
export type ProgramPeriod = (typeof PROGRAM_PERIOD_OPTIONS)[number];

export type AttendanceStatus = 'in_progress' | 'completed';
export type WorkPlanStatus = 'rencana' | 'berjalan' | 'selesai';
export type WorkProgramStatus = 'aktif' | 'evaluasi' | 'selesai';
export type ReportType = 'progress' | 'hasil';
export type ReportFolder = 'laporan-progress' | 'laporan-hasil';

export interface UserProfile {
  uid: string;
  displayName: string;
  position: string;
  unit: string;
  defaultShift: ShiftOption;
  photoURL?: string;
  employeeId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  dateKey: string;
  dayName: string;
  shift: ShiftOption;
  clockInTime: string;
  clockInTimestamp: number;
  clockInPhotoUrl: string;
  clockInPhotoPath: string;
  clockInFileName: string;
  clockInNote: string;
  clockOutTime: string;
  clockOutTimestamp: number;
  clockOutPhotoUrl: string;
  clockOutPhotoPath: string;
  clockOutFileName: string;
  clockOutNote: string;
  status: AttendanceStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WorkPlan {
  id: string;
  userId: string;
  picName: string;
  title: string;
  category: WorkCategory;
  priority: WorkPriority;
  scheduleType: PlanSchedule;
  targetDate: string;
  location: string;
  description: string;
  checklistSummary: ChecklistItem[];
  progressPercent: number;
  status: WorkPlanStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkProgram {
  id: string;
  userId: string;
  code: string;
  title: string;
  period: ProgramPeriod;
  category: WorkCategory;
  objective: string;
  targetMetric: string;
  scheduleLabel: string;
  picName: string;
  startDate: string;
  endDate: string;
  progressPercent: number;
  status: WorkProgramStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkReport {
  id: string;
  userId: string;
  reporterName: string;
  reportType: ReportType;
  title: string;
  category: WorkCategory;
  workDate: string;
  workTime: string;
  dayName: string;
  location: string;
  description: string;
  linkedPlanId: string;
  linkedProgramId: string;
  folderName: ReportFolder;
  photoUrl: string;
  photoStoragePath: string;
  photoFileName: string;
  photoMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  photoSizeBytes: number;
  photoWidth: number;
  photoHeight: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppPage =
  | 'overview'
  | 'attendance'
  | 'calendar'
  | 'plans'
  | 'programs'
  | 'reports'
  | 'archive';

export interface ArchiveFileItem {
  id: string;
  sourceType: 'progress' | 'hasil' | 'absensi-masuk' | 'absensi-pulang';
  folder: 'laporan-progress' | 'laporan-hasil' | 'absensi';
  apiCategory: 'progress' | 'hasil' | 'absensi';
  title: string;
  category: string;
  personName: string;
  dateKey: string;
  dayName: string;
  time: string;
  location: string;
  description: string;
  fileName: string;
  storagePath: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  linkedPlanId?: string;
  linkedProgramId?: string;
  canDelete: boolean;
  reportId?: string;
}
