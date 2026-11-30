import { addDays, daysBetween, isValidISODate, type ISODate } from './dates';
import { MAX_PERIOD_LENGTH, MIN_CYCLE_LENGTH, findOngoingPeriod, sortPeriods } from './cycle';
import {
  DEFAULT_SETTINGS,
  FLOWS,
  MOODS,
  SYMPTOMS,
  type DailyLog,
  type PeriodEntry,
  type Settings,
} from './types';

export const MAX_NOTE_LENGTH = 2000;

export interface PeriodValidation {
  error?: string;
  warning?: string;
}

/** Span a stored period occupies, for overlap checks. */
function spanOf(p: PeriodEntry, ongoingId: string | undefined, today: ISODate): [ISODate, ISODate] {
  if (p.end) return [p.start, p.end];
  if (p.id === ongoingId) return [p.start, today];
  return [p.start, p.start];
}

export function validatePeriod(
  candidate: { id?: string; start: string; end?: string },
  existing: PeriodEntry[],
  today: ISODate,
): PeriodValidation {
  const { start, end } = candidate;
  if (!isValidISODate(start)) return { error: 'Please choose a valid start date.' };
  if (start > today) return { error: "The start date can't be in the future." };
  if (end !== undefined && end !== '') {
    if (!isValidISODate(end)) return { error: 'Please choose a valid end date.' };
    if (end < start) return { error: 'The end date must be on or after the start date.' };
    if (end > today) return { error: "The end date can't be in the future." };
    if (daysBetween(start, end) + 1 > MAX_PERIOD_LENGTH)
      return { error: `A period longer than ${MAX_PERIOD_LENGTH} days can't be recorded. If bleeding lasts this long, please talk to a doctor.` };
  }

  const others = existing.filter((p) => p.id !== candidate.id);
  const ongoing = findOngoingPeriod(others, today);
  const candEnd = end || start;
  for (const o of others) {
    const [os, oe] = spanOf(o, ongoing?.id, today);
    if (start <= oe && candEnd >= os) {
      return { error: `This overlaps a period you already logged (starting ${o.start}). Edit that entry instead.` };
    }
  }

  // Unusually short gap to a neighbouring period – allowed, but flagged.
  const sorted = sortPeriods(others);
  const prev = [...sorted].reverse().find((p) => p.start < start);
  const next = sorted.find((p) => p.start > start);
  if (prev && daysBetween(prev.start, start) < MIN_CYCLE_LENGTH)
    return { warning: `Only ${daysBetween(prev.start, start)} days after your previous period. Very short cycles are left out of averages.` };
  if (next && daysBetween(start, next.start) < MIN_CYCLE_LENGTH)
    return { warning: `Only ${daysBetween(start, next.start)} days before your next logged period. Very short cycles are left out of averages.` };
  return {};
}

export function clampRating(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const r = Math.round(v);
  return r >= 1 && r <= 5 ? r : undefined;
}

/** Normalise a daily log, dropping anything invalid. Throws for an invalid date. */
export function sanitizeLog(input: Partial<DailyLog> & { date: string }): DailyLog {
  if (!isValidISODate(input.date)) throw new Error('Invalid log date.');
  const symptoms = Array.isArray(input.symptoms) ? input.symptoms.filter((s) => (SYMPTOMS as readonly string[]).includes(s)) : [];
  const moods = Array.isArray(input.moods) ? input.moods.filter((m) => (MOODS as readonly string[]).includes(m)) : [];
  return {
    date: input.date,
    flow: input.flow && (FLOWS as readonly string[]).includes(input.flow) ? input.flow : undefined,
    symptoms: [...new Set(symptoms)],
    moods: [...new Set(moods)],
    energy: clampRating(input.energy),
    sleep: clampRating(input.sleep),
    notes: typeof input.notes === 'string' ? input.notes.slice(0, MAX_NOTE_LENGTH) : '',
    updatedAt: typeof input.updatedAt === 'number' ? input.updatedAt : Date.now(),
  };
}

export function isEmptyLog(log: DailyLog): boolean {
  return !log.flow && log.symptoms.length === 0 && log.moods.length === 0 && log.energy === undefined && log.sleep === undefined && log.notes.trim() === '';
}

export function validateCycleSetting(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= MIN_CYCLE_LENGTH && n <= 60 ? n : undefined;
}

export function validatePeriodSetting(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 10 ? n : undefined;
}

export interface ExportFile {
  app: 'luna';
  version: 1;
  exportedAt: string;
  periods: PeriodEntry[];
  logs: DailyLog[];
  settings: Omit<Settings, 'pin' | 'backup'>;
}

/** Validate an imported backup. Returns cleaned data or throws a user-readable error. */
export function parseImport(raw: string, today: ISODate): { periods: PeriodEntry[]; logs: DailyLog[]; settings: Settings } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("This file isn't valid JSON.");
  }
  if (!data || typeof data !== 'object' || (data as { app?: unknown }).app !== 'luna')
    throw new Error("This doesn't look like a Luna backup file.");
  const d = data as Partial<ExportFile>;
  if (!Array.isArray(d.periods) || !Array.isArray(d.logs)) throw new Error('The backup file is missing data.');

  const periods: PeriodEntry[] = [];
  for (const p of d.periods) {
    if (!p || typeof p !== 'object' || !isValidISODate(p.start)) continue;
    const entry: PeriodEntry = { id: typeof p.id === 'string' && p.id ? p.id : crypto.randomUUID(), start: p.start };
    if (p.end && isValidISODate(p.end) && p.end >= p.start && daysBetween(p.start, p.end) < MAX_PERIOD_LENGTH) entry.end = p.end;
    if (entry.start > addDays(today, 0)) continue;
    if (validatePeriod(entry, periods, today).error) continue;
    periods.push(entry);
  }
  const logs: DailyLog[] = [];
  const seen = new Set<string>();
  for (const l of d.logs) {
    try {
      const clean = sanitizeLog(l);
      if (!seen.has(clean.date) && !isEmptyLog(clean)) {
        seen.add(clean.date);
        logs.push(clean);
      }
    } catch {
      /* skip invalid entries */
    }
  }
  const s = (d.settings ?? {}) as Partial<Settings>;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    typicalCycleLength: validateCycleSetting(s.typicalCycleLength),
    typicalPeriodLength: validatePeriodSetting(s.typicalPeriodLength),
    lutealLength: typeof s.lutealLength === 'number' && s.lutealLength >= 9 && s.lutealLength <= 18 ? Math.round(s.lutealLength) : 14,
    weekStartsOn: s.weekStartsOn === 0 ? 0 : 1,
    showFertility: s.showFertility !== false,
    reminders: { ...DEFAULT_SETTINGS.reminders, enabled: false },
    onboarded: true,
  };
  return { periods, logs, settings };
}
