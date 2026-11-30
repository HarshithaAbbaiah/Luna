import { describe, expect, it } from 'vitest';
import { DAY_MS, backupIntervalLabel, daysSinceBackup, isBackupDue, sanitizeBackup, type BackupState } from './backup';

const NOW = Date.UTC(2026, 10, 30, 12);
const ago = (days: number) => NOW - days * DAY_MS;
const base: BackupState = { reminderDays: 30, changed: true };

describe('isBackupDue', () => {
  it('never reminds before any real data exists', () => {
    expect(isBackupDue({ ...base, changed: false }, NOW)).toBe(false);
    expect(isBackupDue({ ...base, startedAt: undefined }, NOW)).toBe(false);
  });
  it('first reminder comes 7 days after starting, not immediately', () => {
    expect(isBackupDue({ ...base, startedAt: ago(6) }, NOW)).toBe(false);
    expect(isBackupDue({ ...base, startedAt: ago(7) }, NOW)).toBe(true);
  });
  it('then repeats every interval after the last backup', () => {
    expect(isBackupDue({ ...base, startedAt: ago(100), lastAt: ago(29) }, NOW)).toBe(false);
    expect(isBackupDue({ ...base, startedAt: ago(100), lastAt: ago(30) }, NOW)).toBe(true);
    expect(isBackupDue({ ...base, reminderDays: 14, lastAt: ago(14) }, NOW)).toBe(true);
    expect(isBackupDue({ ...base, reminderDays: 60, lastAt: ago(45) }, NOW)).toBe(false);
  });
  it('does not nag when nothing changed since the last backup', () => {
    expect(isBackupDue({ ...base, changed: false, lastAt: ago(90) }, NOW)).toBe(false);
  });
  it('respects snooze and "never"', () => {
    expect(isBackupDue({ ...base, lastAt: ago(40), snoozedUntil: NOW + DAY_MS }, NOW)).toBe(false);
    expect(isBackupDue({ ...base, lastAt: ago(40), snoozedUntil: NOW - 1 }, NOW)).toBe(true);
    expect(isBackupDue({ ...base, reminderDays: 0, lastAt: ago(400) }, NOW)).toBe(false);
  });
});

describe('helpers', () => {
  it('counts days since the last backup', () => {
    expect(daysSinceBackup({ ...base, lastAt: ago(12.5) }, NOW)).toBe(12);
    expect(daysSinceBackup(base, NOW)).toBeUndefined();
  });
  it('labels intervals', () => {
    expect(backupIntervalLabel(0)).toBe('Never');
    expect(backupIntervalLabel(30)).toBe('Every month');
  });
  it('sanitizes stored or imported state', () => {
    expect(sanitizeBackup(undefined)).toEqual({ reminderDays: 30, changed: false, lastAt: undefined, startedAt: undefined, snoozedUntil: undefined });
    expect(sanitizeBackup({ reminderDays: 7, lastAt: -5, changed: 'yes' })).toMatchObject({ reminderDays: 30, lastAt: undefined, changed: false });
    expect(sanitizeBackup({ reminderDays: 0, lastAt: 123, changed: true })).toMatchObject({ reminderDays: 0, lastAt: 123, changed: true });
  });
});
