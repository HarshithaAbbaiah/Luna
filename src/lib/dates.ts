/**
 * Calendar-date utilities.
 *
 * All dates in Luna are plain calendar dates stored as ISO strings ("YYYY-MM-DD").
 * Arithmetic is done on integer "day numbers" (days since 1970-01-01, UTC), which
 * makes month/year boundaries, leap years and daylight-saving changes irrelevant:
 * a day is always exactly one integer step.
 */

export type ISODate = string;

const MS_PER_DAY = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/** True when `value` is a real calendar date in YYYY-MM-DD form (e.g. rejects 2025-02-30). */
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo - 1);
}

function parse(iso: ISODate): [number, number, number] {
  const m = ISO_RE.exec(iso);
  if (!m) throw new RangeError(`Invalid date: "${iso}"`);
  return [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
}

/** Days since the Unix epoch for a calendar date. */
export function toDayNumber(iso: ISODate): number {
  const [y, mo, d] = parse(iso);
  return Math.round(Date.UTC(y, mo, d) / MS_PER_DAY);
}

export function fromDayNumber(n: number): ISODate {
  const dt = new Date(n * MS_PER_DAY);
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addDays(iso: ISODate, days: number): ISODate {
  return fromDayNumber(toDayNumber(iso) + Math.round(days));
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** Inclusive range check. */
export function isWithin(iso: ISODate, start: ISODate, end: ISODate): boolean {
  return iso >= start && iso <= end; // ISO strings compare lexicographically == chronologically
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function minISO(a: ISODate, b: ISODate): ISODate {
  return a <= b ? a : b;
}

export function maxISO(a: ISODate, b: ISODate): ISODate {
  return a >= b ? a : b;
}

/** The user's local calendar date for `now` (not UTC – a period logged at 11pm belongs to that evening). */
export function todayISO(now: Date = new Date()): ISODate {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

export function makeISO(year: number, month0: number, day: number): ISODate {
  return `${pad(year, 4)}-${pad(month0 + 1)}-${pad(day)}`;
}

export function yearMonthOf(iso: ISODate): { year: number; month0: number } {
  const [y, mo] = parse(iso);
  return { year: y, month0: mo };
}

/** "YYYY-MM" key for grouping by month. */
export function monthKey(iso: ISODate): string {
  return iso.slice(0, 7);
}

/** Shift a (year, month) pair by `delta` months, crossing year boundaries correctly. */
export function shiftMonth(year: number, month0: number, delta: number): { year: number; month0: number } {
  const total = year * 12 + month0 + delta;
  return { year: Math.floor(total / 12), month0: ((total % 12) + 12) % 12 };
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(iso: ISODate): number {
  return new Date(toDayNumber(iso) * MS_PER_DAY).getUTCDay();
}

/**
 * The dates shown in a month view: whole weeks covering the month, starting on
 * `weekStartsOn` (0 = Sunday, 1 = Monday). Always 6 rows (42 cells) so the grid
 * height never jumps between months.
 */
export function monthGrid(year: number, month0: number, weekStartsOn: 0 | 1 = 1): ISODate[] {
  const first = makeISO(year, month0, 1);
  const offset = (weekday(first) - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function toUTCDate(iso: ISODate): Date {
  return new Date(toDayNumber(iso) * MS_PER_DAY);
}

export function formatDate(iso: ISODate, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(toUTCDate(iso));
}

export function formatLong(iso: ISODate): string {
  return formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatMonthYear(year: number, month0: number): string {
  return formatDate(makeISO(year, month0, 1), { month: 'long', year: 'numeric' });
}

export function weekdayLabels(weekStartsOn: 0 | 1 = 1): string[] {
  // 2024-01-07 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => formatDate(addDays('2024-01-07', i + weekStartsOn), { weekday: 'narrow' }));
}

/** Iterate every date from start to end inclusive. */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const n = daysBetween(start, end);
  if (n < 0) return [];
  return Array.from({ length: n + 1 }, (_, i) => addDays(start, i));
}
