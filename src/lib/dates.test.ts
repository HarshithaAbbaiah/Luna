import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  daysInMonth,
  eachDay,
  fromDayNumber,
  isValidISODate,
  monthGrid,
  shiftMonth,
  toDayNumber,
  todayISO,
  weekday,
} from './dates';

describe('isValidISODate', () => {
  it('accepts real dates', () => {
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2025-12-31')).toBe(true);
  });
  it('rejects impossible or malformed dates', () => {
    expect(isValidISODate('2025-02-29')).toBe(false);
    expect(isValidISODate('2025-04-31')).toBe(false);
    expect(isValidISODate('2025-13-01')).toBe(false);
    expect(isValidISODate('2025-1-01')).toBe(false);
    expect(isValidISODate('')).toBe(false);
    expect(isValidISODate(20250101)).toBe(false);
    expect(isValidISODate(undefined)).toBe(false);
  });
});

describe('day arithmetic', () => {
  it('round-trips day numbers', () => {
    expect(fromDayNumber(toDayNumber('2026-11-29'))).toBe('2026-11-29');
    expect(toDayNumber('1970-01-01')).toBe(0);
  });
  it('crosses month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('crosses year boundaries', () => {
    expect(addDays('2025-12-25', 10)).toBe('2026-01-04');
    expect(addDays('2026-01-03', -5)).toBe('2025-12-29');
    expect(daysBetween('2025-12-20', '2026-01-17')).toBe(28);
  });
  it('handles leap years', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
    expect(daysBetween('2024-01-01', '2025-01-01')).toBe(366);
    expect(daysBetween('2025-01-01', '2026-01-01')).toBe(365);
    expect(addDays('2100-02-28', 1)).toBe('2100-03-01'); // 2100 is not a leap year
  });
  it('is unaffected by daylight saving changes', () => {
    // DST transitions in Europe/US happen in late March / early November.
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
  });
  it('returns negative differences for earlier dates', () => {
    expect(daysBetween('2026-02-10', '2026-02-01')).toBe(-9);
  });
});

describe('calendar helpers', () => {
  it('knows month lengths', () => {
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2025, 1)).toBe(28);
    expect(daysInMonth(2025, 11)).toBe(31);
  });
  it('shifts months across years', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month0: 11 });
    expect(shiftMonth(2025, 11, 1)).toEqual({ year: 2026, month0: 0 });
    expect(shiftMonth(2026, 5, -18)).toEqual({ year: 2024, month0: 11 });
  });
  it('computes weekdays', () => {
    expect(weekday('2024-01-07')).toBe(0); // Sunday
    expect(weekday('2026-11-29')).toBe(0);
  });
  it('builds a 42-cell month grid starting on the right weekday', () => {
    const grid = monthGrid(2026, 1, 1); // Feb 2026, Monday start; Feb 1 is a Sunday
    expect(grid).toHaveLength(42);
    expect(weekday(grid[0])).toBe(1);
    expect(grid[0]).toBe('2026-01-26');
    expect(grid).toContain('2026-02-28');
    const sunGrid = monthGrid(2026, 1, 0);
    expect(sunGrid[0]).toBe('2026-02-01');
  });
  it('lists each day inclusively', () => {
    expect(eachDay('2025-12-30', '2026-01-02')).toEqual(['2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02']);
    expect(eachDay('2026-01-02', '2026-01-01')).toEqual([]);
  });
  it('uses local date for today', () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
