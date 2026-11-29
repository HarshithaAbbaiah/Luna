import { describe, expect, it } from 'vitest';
import { parseImport, sanitizeLog, validatePeriod, isEmptyLog, validateCycleSetting } from './validation';
import { createPin, isValidPinFormat, lockoutSeconds, verifyPin } from './pin';
import { buildSchedule, dueReminders, pruneShown } from './reminders';
import { computeStats, predict } from './cycle';
import { generateDemoData } from './demo';
import { monthlyStats, symptomFrequency } from './insights';
import { DEFAULT_SETTINGS, type DailyLog, type PeriodEntry } from './types';

const today = '2026-11-29';

describe('validatePeriod', () => {
  const existing: PeriodEntry[] = [
    { id: 'a', start: '2026-10-01', end: '2026-10-05' },
    { id: 'b', start: '2026-10-30', end: '2026-11-03' },
  ];
  it('accepts a valid new period', () => {
    expect(validatePeriod({ start: '2026-11-27' }, existing, today)).toEqual({});
  });
  it('rejects future dates, reversed ranges and over-long periods', () => {
    expect(validatePeriod({ start: '2026-12-01' }, existing, today).error).toMatch(/future/);
    expect(validatePeriod({ start: '2026-11-20', end: '2026-11-18' }, existing, today).error).toMatch(/on or after/);
    expect(validatePeriod({ start: '2026-11-01', end: '2026-11-30' }, [], today).error).toMatch(/future/);
    expect(validatePeriod({ start: '2026-09-01', end: '2026-09-20' }, [], today).error).toMatch(/longer than/);
    expect(validatePeriod({ start: '2026-02-30' }, [], today).error).toMatch(/valid start/);
  });
  it('rejects overlaps but allows editing an entry in place', () => {
    expect(validatePeriod({ start: '2026-10-04', end: '2026-10-08' }, existing, today).error).toMatch(/overlaps/);
    expect(validatePeriod({ start: '2026-09-28', end: '2026-10-01' }, existing, today).error).toMatch(/overlaps/);
    expect(validatePeriod({ id: 'a', start: '2026-10-02', end: '2026-10-06' }, existing, today).error).toBeUndefined();
  });
  it('warns about very short cycles', () => {
    expect(validatePeriod({ start: '2026-10-12' }, existing, today).warning).toMatch(/Only 11 days/);
  });
});

describe('sanitizeLog', () => {
  it('drops unknown values and clamps ratings', () => {
    const l = sanitizeLog({
      date: '2026-11-01',
      flow: 'gushing' as never,
      symptoms: ['cramps', 'cramps', 'fever' as never],
      moods: ['happy'],
      energy: 9,
      sleep: 3.4,
      notes: 'x'.repeat(5000),
    });
    expect(l.flow).toBeUndefined();
    expect(l.symptoms).toEqual(['cramps']);
    expect(l.energy).toBeUndefined();
    expect(l.sleep).toBe(3);
    expect(l.notes.length).toBe(2000);
  });
  it('rejects invalid dates and detects empty logs', () => {
    expect(() => sanitizeLog({ date: 'nope' })).toThrow();
    expect(isEmptyLog(sanitizeLog({ date: '2026-11-01', notes: '  ' }))).toBe(true);
  });
  it('validates cycle setting', () => {
    expect(validateCycleSetting('31')).toBe(31);
    expect(validateCycleSetting('5')).toBeUndefined();
    expect(validateCycleSetting('')).toBeUndefined();
  });
});

describe('parseImport', () => {
  it('rejects junk', () => {
    expect(() => parseImport('not json', today)).toThrow(/valid JSON/);
    expect(() => parseImport('{"foo":1}', today)).toThrow(/Luna backup/);
  });
  it('imports valid data and skips invalid / overlapping entries', () => {
    const raw = JSON.stringify({
      app: 'luna',
      version: 1,
      periods: [
        { id: 'x', start: '2026-10-01', end: '2026-10-05' },
        { id: 'y', start: '2026-10-03' }, // overlaps
        { id: 'z', start: '2030-01-01' }, // future
        { id: 'w', start: 'bad' },
      ],
      logs: [{ date: '2026-10-01', flow: 'heavy', symptoms: [], moods: [], notes: '' }, { date: 'bad' }],
      settings: { typicalCycleLength: 30, lutealLength: 99 },
    });
    const r = parseImport(raw, today);
    expect(r.periods.map((p) => p.id)).toEqual(['x']);
    expect(r.logs).toHaveLength(1);
    expect(r.settings.typicalCycleLength).toBe(30);
    expect(r.settings.lutealLength).toBe(14);
    expect(r.settings.reminders.enabled).toBe(false);
  });
});

describe('PIN', () => {
  it('hashes and verifies', async () => {
    const pin = await createPin('2468');
    expect(pin.hash).not.toContain('2468');
    expect(await verifyPin('2468', pin)).toBe(true);
    expect(await verifyPin('2469', pin)).toBe(false);
  });
  it('validates format and lockout', () => {
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('12a4')).toBe(false);
    expect(lockoutSeconds(4)).toBe(0);
    expect(lockoutSeconds(5)).toBe(30);
    expect(lockoutSeconds(20)).toBe(300);
  });
});

describe('reminders', () => {
  const periods: PeriodEntry[] = [
    { id: '1', start: '2026-10-01', end: '2026-10-05' },
    { id: '2', start: '2026-10-31', end: '2026-11-04' },
  ];
  const stats = computeStats(periods, DEFAULT_SETTINGS);
  const preds = predict(periods, stats, DEFAULT_SETTINGS, '2026-11-20');
  const r = { ...DEFAULT_SETTINGS.reminders, enabled: true, periodDaysBefore: 2 };

  it('schedules nothing when disabled', () => {
    expect(buildSchedule(preds, { ...r, enabled: false }).items).toEqual([]);
  });
  it('fires the period reminder N days before, once', () => {
    const sched = buildSchedule(preds, r);
    expect(dueReminders(sched, '2026-11-27', 9, new Set(), true)).toHaveLength(0);
    const due = dueReminders(sched, '2026-11-28', 9, new Set(), true);
    expect(due).toHaveLength(1);
    expect(due[0].body).toMatch(/estimate/);
    expect(dueReminders(sched, '2026-11-29', 9, new Set([due[0].tag]), true)).toHaveLength(0);
  });
  it('daily log reminder respects the hour and whether today is logged', () => {
    const sched = buildSchedule(preds, { ...r, periodReminder: false, dailyLogReminder: true, dailyLogHour: 20 });
    expect(dueReminders(sched, '2026-11-21', 19, new Set(), false)).toHaveLength(0);
    expect(dueReminders(sched, '2026-11-21', 20, new Set(), false)).toHaveLength(1);
    expect(dueReminders(sched, '2026-11-21', 21, new Set(), true)).toHaveLength(0);
  });
  it('discreet mode hides details', () => {
    const sched = buildSchedule(preds, { ...r, discreet: true });
    expect(sched.items[0].body).not.toMatch(/period/i);
  });
  it('prunes old shown tags', () => {
    expect(pruneShown(['period-2026-01-01-2', 'log-2026-11-28'], today)).toEqual(['log-2026-11-28']);
  });
});

describe('demo data and insights', () => {
  it('generates plausible, non-overlapping demo periods that never extend into the future', () => {
    const d = generateDemoData(today);
    expect(d.periods.length).toBe(10);
    for (let i = 0; i < d.periods.length; i++) {
      expect(validatePeriod(d.periods[i], d.periods.slice(0, i), today).error).toBeUndefined();
    }
    expect(d.logs.every((l) => l.date <= today)).toBe(true);
    const s = computeStats(d.periods, d.settings);
    expect(s.averageCycleLength).toBeGreaterThanOrEqual(26);
    expect(s.averageCycleLength).toBeLessThanOrEqual(33);
  });
  it('computes monthly statistics across a year boundary', () => {
    const periods: PeriodEntry[] = [{ id: '1', start: '2025-12-30', end: '2026-01-02' }];
    const logs: DailyLog[] = [
      { date: '2025-12-30', symptoms: ['cramps'], moods: ['sad'], energy: 2, notes: '', updatedAt: 0 },
      { date: '2026-01-01', symptoms: ['cramps', 'fatigue'], moods: [], energy: 4, notes: '', updatedAt: 0 },
    ];
    const m = monthlyStats(periods, logs, '2026-01-15', 2);
    expect(m.map((x) => x.key)).toEqual(['2025-12', '2026-01']);
    expect(m[0].periodDays).toBe(2);
    expect(m[1].periodDays).toBe(2);
    expect(m[0].periodsStarted).toBe(1);
    expect(m[1].avgEnergy).toBe(4);
    expect(m[0].topSymptom).toBe('cramps');
    expect(symptomFrequency(logs)[0]).toEqual({ symptom: 'cramps', count: 2 });
  });
});
