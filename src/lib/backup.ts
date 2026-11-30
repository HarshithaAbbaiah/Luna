/**
 * Backup reminders. Exported JSON files are the only way to recover Luna's data
 * (it never leaves the device), so Luna gently reminds the user to make one.
 */

export const DAY_MS = 86_400_000;
/** First reminder this long after the user starts logging, if they've never backed up. */
export const FIRST_BACKUP_AFTER_DAYS = 7;
export const SNOOZE_DAYS = 3;
export const BACKUP_INTERVAL_OPTIONS = [14, 30, 60, 0] as const; // 0 = never

export interface BackupState {
  /** Remind every N days after the last backup (0 = never remind). */
  reminderDays: number;
  /** When the last JSON backup was downloaded (ms). */
  lastAt?: number;
  /** When real data was first saved (ms) – the clock for the very first reminder. */
  startedAt?: number;
  /** Don't remind before this time (ms). */
  snoozedUntil?: number;
  /** True when data changed since the last backup. */
  changed: boolean;
}

export const DEFAULT_BACKUP: BackupState = { reminderDays: 30, changed: false };

export function isBackupDue(b: BackupState, now: number): boolean {
  if (!b.reminderDays || !b.changed) return false;
  if (b.snoozedUntil !== undefined && now < b.snoozedUntil) return false;
  if (b.lastAt !== undefined) return now - b.lastAt >= b.reminderDays * DAY_MS;
  if (b.startedAt === undefined) return false;
  return now - b.startedAt >= Math.min(FIRST_BACKUP_AFTER_DAYS, b.reminderDays) * DAY_MS;
}

/** Whole days since the last backup, or undefined if never backed up. */
export function daysSinceBackup(b: BackupState, now: number): number | undefined {
  return b.lastAt === undefined ? undefined : Math.max(0, Math.floor((now - b.lastAt) / DAY_MS));
}

export function backupIntervalLabel(days: number): string {
  if (days === 0) return 'Never';
  if (days === 14) return 'Every 2 weeks';
  if (days === 30) return 'Every month';
  if (days === 60) return 'Every 2 months';
  return `Every ${days} days`;
}

/** Normalise stored backup state (older data has none; imports may contain junk). */
export function sanitizeBackup(input: unknown): BackupState {
  const b = (input && typeof input === 'object' ? input : {}) as Partial<BackupState>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  return {
    reminderDays: (BACKUP_INTERVAL_OPTIONS as readonly number[]).includes(b.reminderDays as number) ? (b.reminderDays as number) : DEFAULT_BACKUP.reminderDays,
    lastAt: num(b.lastAt),
    startedAt: num(b.startedAt),
    snoozedUntil: num(b.snoozedUntil),
    changed: b.changed === true,
  };
}
