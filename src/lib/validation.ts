// Defensive payload helpers synchronized verbatim with firebase-blueprint.json

export const BLUEPRINT_LIMITS = {
  id: 128,
  displayName: 120,
  position: 120,
  unit: 120,
  employeeId: 64,
  title: 160,
  location: 120,
  note: 400,
  description: 1000,
  objective: 800,
  targetMetric: 240,
  scheduleLabel: 120,
  programCode: 32,
  checklistMaxItems: 15,
  checklistText: 160,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const PROGRAM_CODE_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function sanitizeProgramCode(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
  return cleaned.slice(0, BLUEPRINT_LIMITS.programCode);
}
