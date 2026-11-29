/**
 * Cycle engine – every calculation Luna shows is derived here from recorded data.
 *
 * Principles:
 *  - Never assume a 28-day cycle. Predictions are based on the user's own recorded
 *    cycles; before any full cycle exists we only predict if the user has entered a
 *    typical cycle length in Settings, and we say so.
 *  - Cycles that are implausibly short/long (likely a missed or mistaken log) are
 *    kept in history but excluded from averages.
 *  - Everything predicted is an estimate and is labelled as such in the UI.
 */
import {
  addDays,
  daysBetween,
  eachDay,
  maxISO,
  minISO,
  type ISODate,
} from './dates';
import type { PeriodEntry, Settings } from './types';

export const MIN_CYCLE_LENGTH = 15;
export const MAX_CYCLE_LENGTH = 90;
export const MAX_PERIOD_LENGTH = 15;
/** A period without an end date is treated as ongoing for at most this many days. */
export const ONGOING_PERIOD_MAX_DAYS = 10;
/** How many recent valid cycles predictions are based on. */
export const PREDICTION_WINDOW = 6;
/** How many recent valid cycles the regularity rating looks at. */
export const REGULARITY_WINDOW = 12;
export const FERTILE_DAYS_BEFORE_OVULATION = 5;
export const FERTILE_DAYS_AFTER_OVULATION = 1;

export interface Cycle {
  start: ISODate;
  nextStart: ISODate;
  length: number;
  periodLength?: number;
  /** False when the length is outside the plausible range and is left out of averages. */
  included: boolean;
}

export type Regularity = 'regular' | 'somewhat-irregular' | 'irregular' | 'insufficient';
export type Confidence = 'none' | 'low' | 'medium' | 'high';
export type PredictionSource = 'history' | 'settings' | 'none';

export interface CycleStats {
  periodCount: number;
  cycles: Cycle[];
  validCycleCount: number;
  /** Mean of all valid recorded cycles (rounded to 0.1). */
  averageCycleLength?: number;
  shortestCycle?: number;
  longestCycle?: number;
  /** Standard deviation of recent valid cycles. */
  cycleStdDev?: number;
  /** Cycle length used for predictions (whole days). */
  predictionLength?: number;
  predictionSource: PredictionSource;
  averagePeriodLength?: number;
  regularity: Regularity;
  /** Longest minus shortest of the recent valid cycles. */
  regularityRange?: number;
  confidence: Confidence;
}

export interface PredictedCycle {
  periodStart: ISODate;
  periodEnd: ISODate;
  ovulation: ISODate;
  fertileStart: ISODate;
  fertileEnd: ISODate;
  /** False for the cycle in progress when it's already past ovulation etc. – used to avoid drawing stale windows. */
  showFertility: boolean;
}

export interface Predictions {
  available: boolean;
  /** Why predictions aren't available (when `available` is false). */
  reason?: 'no-periods' | 'need-more-data' | 'stale';
  nextPeriod?: ISODate;
  /** Uncertainty range for the next period, when variability is known. */
  nextPeriodEarliest?: ISODate;
  nextPeriodLatest?: ISODate;
  daysUntilNext?: number;
  /** Days the period is overdue (0 when not late). */
  lateDays: number;
  /** The next fertile window that hasn't fully passed. */
  ovulation?: ISODate;
  fertileStart?: ISODate;
  fertileEnd?: ISODate;
  cycles: PredictedCycle[];
}

export type Phase = 'menstrual' | 'follicular' | 'fertile' | 'ovulation' | 'luteal' | 'late' | 'unknown' | 'none';

export interface CurrentStatus {
  phase: Phase;
  cycleDay?: number;
  lastPeriodStart?: ISODate;
  ongoingPeriod?: PeriodEntry;
  /** Day number within the ongoing period. */
  periodDay?: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function mean(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Population standard deviation. */
export function stdDev(values: number[]): number | undefined {
  const m = mean(values);
  if (m === undefined) return undefined;
  return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length);
}

export function sortPeriods(periods: PeriodEntry[]): PeriodEntry[] {
  return [...periods].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** Recorded length in days (inclusive), or undefined if no end date. */
export function periodLength(p: PeriodEntry): number | undefined {
  if (!p.end) return undefined;
  return daysBetween(p.start, p.end) + 1;
}

/** The latest period counts as ongoing if it has no end and started recently. */
export function findOngoingPeriod(periods: PeriodEntry[], today: ISODate): PeriodEntry | undefined {
  const sorted = sortPeriods(periods);
  const last = sorted[sorted.length - 1];
  if (!last || last.end) return undefined;
  const since = daysBetween(last.start, today);
  return since >= 0 && since < ONGOING_PERIOD_MAX_DAYS ? last : undefined;
}

export function buildCycles(periods: PeriodEntry[]): Cycle[] {
  const sorted = sortPeriods(periods);
  const cycles: Cycle[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const length = daysBetween(sorted[i].start, sorted[i + 1].start);
    cycles.push({
      start: sorted[i].start,
      nextStart: sorted[i + 1].start,
      length,
      periodLength: periodLength(sorted[i]),
      included: length >= MIN_CYCLE_LENGTH && length <= MAX_CYCLE_LENGTH,
    });
  }
  return cycles;
}

export function classifyRegularity(lengths: number[]): { regularity: Regularity; range?: number } {
  if (lengths.length < 3) return { regularity: 'insufficient' };
  const range = Math.max(...lengths) - Math.min(...lengths);
  // Based on FIGO guidance: a variation of up to ~7 days between shortest and longest cycle is regular.
  if (range <= 7) return { regularity: 'regular', range };
  if (range <= 20) return { regularity: 'somewhat-irregular', range };
  return { regularity: 'irregular', range };
}

export function computeStats(periods: PeriodEntry[], settings: Pick<Settings, 'typicalCycleLength' | 'typicalPeriodLength'>): CycleStats {
  const sorted = sortPeriods(periods);
  const cycles = buildCycles(sorted);
  const valid = cycles.filter((c) => c.included).map((c) => c.length);
  const recent = valid.slice(-PREDICTION_WINDOW);
  const regularitySample = valid.slice(-REGULARITY_WINDOW);
  const { regularity, range } = classifyRegularity(regularitySample);

  const periodLengths = sorted
    .map(periodLength)
    .filter((n): n is number => n !== undefined && n >= 1 && n <= MAX_PERIOD_LENGTH);

  const avg = mean(valid);
  const recentMean = mean(recent);
  const sd = recent.length >= 2 ? stdDev(recent) : undefined;

  let predictionLength: number | undefined;
  let predictionSource: PredictionSource = 'none';
  if (recentMean !== undefined) {
    predictionLength = Math.round(recentMean);
    predictionSource = 'history';
  } else if (settings.typicalCycleLength) {
    predictionLength = settings.typicalCycleLength;
    predictionSource = 'settings';
  }

  let confidence: Confidence = 'none';
  if (predictionSource === 'settings' || (predictionSource === 'history' && recent.length < 3)) confidence = 'low';
  else if (predictionSource === 'history') {
    confidence = recent.length >= PREDICTION_WINDOW && sd !== undefined && sd <= 3 ? 'high' : sd !== undefined && sd > 7 ? 'low' : 'medium';
  }

  const avgPeriod = mean(periodLengths);

  return {
    periodCount: sorted.length,
    cycles,
    validCycleCount: valid.length,
    averageCycleLength: avg !== undefined ? round1(avg) : undefined,
    shortestCycle: valid.length ? Math.min(...valid) : undefined,
    longestCycle: valid.length ? Math.max(...valid) : undefined,
    cycleStdDev: sd !== undefined ? round1(sd) : undefined,
    predictionLength,
    predictionSource,
    averagePeriodLength: avgPeriod !== undefined ? round1(avgPeriod) : settings.typicalPeriodLength,
    regularity,
    regularityRange: range,
    confidence,
  };
}

/** Period length to use when drawing predicted periods / unended periods. */
export function estimatedPeriodLength(stats: CycleStats, settings: Pick<Settings, 'typicalPeriodLength'>): number | undefined {
  if (stats.averagePeriodLength !== undefined) return Math.max(1, Math.round(stats.averagePeriodLength));
  return settings.typicalPeriodLength;
}

function fertileFor(periodStart: ISODate, cycleStart: ISODate, luteal: number) {
  const ovulation = maxISO(addDays(periodStart, -luteal), addDays(cycleStart, 1));
  return {
    ovulation,
    fertileStart: maxISO(addDays(ovulation, -FERTILE_DAYS_BEFORE_OVULATION), cycleStart),
    fertileEnd: addDays(ovulation, FERTILE_DAYS_AFTER_OVULATION),
  };
}

export function predict(
  periods: PeriodEntry[],
  stats: CycleStats,
  settings: Pick<Settings, 'lutealLength' | 'typicalPeriodLength'>,
  today: ISODate,
  count = 3,
): Predictions {
  const sorted = sortPeriods(periods);
  const last = sorted[sorted.length - 1];
  if (!last) return { available: false, reason: 'no-periods', lateDays: 0, cycles: [] };
  const L = stats.predictionLength;
  if (!L) return { available: false, reason: 'need-more-data', lateDays: 0, cycles: [] };
  const sinceLast = daysBetween(last.start, today);
  if (sinceLast > Math.max(MAX_CYCLE_LENGTH, 2 * L)) return { available: false, reason: 'stale', lateDays: 0, cycles: [] };

  const luteal = Math.min(Math.max(settings.lutealLength || 14, 9), 18);
  const pLen = estimatedPeriodLength(stats, settings) ?? 1;

  const firstPredicted = addDays(last.start, L);
  const ongoing = findOngoingPeriod(sorted, today);
  const lateDays = !ongoing && firstPredicted < today ? daysBetween(firstPredicted, today) : 0;
  // When late, the next period is expected "any day now": anchor upcoming predictions on today.
  const anchor = lateDays > 0 ? today : firstPredicted;

  const cycles: PredictedCycle[] = [];
  for (let k = 0; k < count; k++) {
    const periodStart = addDays(anchor, k * L);
    const cycleStart = k === 0 ? last.start : addDays(anchor, (k - 1) * L);
    const f = fertileFor(periodStart, cycleStart, luteal);
    cycles.push({
      periodStart,
      periodEnd: addDays(periodStart, pLen - 1),
      ...f,
      showFertility: !(k === 0 && lateDays > 0),
    });
  }

  const upcoming = cycles.find((c) => c.showFertility && c.fertileEnd >= today);
  const sd = stats.cycleStdDev;
  const spread = stats.predictionSource === 'history' && stats.validCycleCount >= 3 && sd ? Math.max(1, Math.round(sd)) : undefined;

  return {
    available: true,
    nextPeriod: anchor,
    nextPeriodEarliest: spread && lateDays === 0 ? maxISO(addDays(anchor, -spread), today) : undefined,
    nextPeriodLatest: spread && lateDays === 0 ? addDays(anchor, spread) : undefined,
    daysUntilNext: Math.max(0, daysBetween(today, anchor)),
    lateDays,
    ovulation: upcoming?.ovulation,
    fertileStart: upcoming?.fertileStart,
    fertileEnd: upcoming?.fertileEnd,
    cycles,
  };
}

export function currentStatus(
  periods: PeriodEntry[],
  stats: CycleStats,
  preds: Predictions,
  settings: Pick<Settings, 'lutealLength'>,
  today: ISODate,
): CurrentStatus {
  const sorted = sortPeriods(periods).filter((p) => p.start <= today);
  const last = sorted[sorted.length - 1];
  if (!last) return { phase: 'none' };
  const cycleDay = daysBetween(last.start, today) + 1;
  const ongoing = findOngoingPeriod(sorted, today);
  const inRecordedPeriod = last.end ? today <= last.end : false;

  if (ongoing || inRecordedPeriod) {
    return { phase: 'menstrual', cycleDay, lastPeriodStart: last.start, ongoingPeriod: ongoing, periodDay: cycleDay };
  }
  if (!preds.available || !stats.predictionLength) {
    return { phase: 'unknown', cycleDay: preds.reason === 'stale' ? undefined : cycleDay, lastPeriodStart: last.start };
  }
  if (preds.lateDays > 0) return { phase: 'late', cycleDay, lastPeriodStart: last.start };

  const current = preds.cycles[0];
  const luteal = Math.min(Math.max(settings.lutealLength || 14, 9), 18);
  const { ovulation, fertileStart, fertileEnd } = current ?? fertileFor(addDays(last.start, stats.predictionLength), last.start, luteal);
  let phase: Phase;
  if (Math.abs(daysBetween(ovulation, today)) <= 1 && today <= fertileEnd) phase = 'ovulation';
  else if (today >= fertileStart && today <= fertileEnd) phase = 'fertile';
  else if (today < fertileStart) phase = 'follicular';
  else phase = 'luteal';
  return { phase, cycleDay, lastPeriodStart: last.start };
}

export type DayKind = {
  period: boolean;
  /** Period day estimated because no end date was recorded. */
  periodEstimated: boolean;
  predictedPeriod: boolean;
  fertile: boolean;
  ovulation: boolean;
};

/**
 * Classify every date in [from, to] for the calendar. Returns only dates that have
 * something to show.
 */
export function classifyDays(
  periods: PeriodEntry[],
  stats: CycleStats,
  preds: Predictions,
  settings: Pick<Settings, 'typicalPeriodLength' | 'showFertility'>,
  today: ISODate,
  from: ISODate,
  to: ISODate,
): Map<ISODate, DayKind> {
  const map = new Map<ISODate, DayKind>();
  const get = (d: ISODate) => {
    let k = map.get(d);
    if (!k) {
      k = { period: false, periodEstimated: false, predictedPeriod: false, fertile: false, ovulation: false };
      map.set(d, k);
    }
    return k;
  };
  const sorted = sortPeriods(periods);
  const ongoing = findOngoingPeriod(sorted, today);
  const estLen = estimatedPeriodLength(stats, settings);

  for (const p of sorted) {
    let end: ISODate;
    let estimatedFrom: ISODate | undefined;
    if (p.end) end = p.end;
    else if (ongoing && p.id === ongoing.id) end = today;
    else {
      end = addDays(p.start, (estLen ?? 1) - 1);
      estimatedFrom = addDays(p.start, 1);
    }
    if (end < from || p.start > to) continue;
    for (const d of eachDay(maxISO(p.start, from), minISO(end, to))) {
      const k = get(d);
      k.period = true;
      if (estimatedFrom && d >= estimatedFrom) k.periodEstimated = true;
    }
  }

  if (preds.available) {
    for (const c of preds.cycles) {
      for (const d of eachDay(maxISO(c.periodStart, from), minISO(c.periodEnd, to))) {
        const k = get(d);
        if (!k.period) k.predictedPeriod = true;
      }
      if (settings.showFertility && c.showFertility) {
        for (const d of eachDay(maxISO(c.fertileStart, from), minISO(c.fertileEnd, to))) {
          const k = get(d);
          if (!k.period) k.fertile = true;
        }
        if (c.ovulation >= from && c.ovulation <= to && !get(c.ovulation).period) get(c.ovulation).ovulation = true;
      }
    }
  }
  return map;
}

export const PHASE_INFO: Record<Phase, { label: string; description: string }> = {
  menstrual: { label: 'Period', description: 'Your period is here. Rest, hydrate and be gentle with yourself.' },
  follicular: { label: 'Follicular phase', description: 'Estrogen is rising – many people feel energy and mood lift.' },
  fertile: { label: 'Fertile window', description: 'Estimated fertile days. This is an estimate, not contraception.' },
  ovulation: { label: 'Ovulation (est.)', description: 'Estimated ovulation day, based on your average cycle.' },
  luteal: { label: 'Luteal phase', description: 'Progesterone rises. PMS symptoms may show up toward the end.' },
  late: { label: 'Period expected', description: 'Your period is later than estimated. Cycles naturally vary.' },
  unknown: { label: 'Learning your cycle', description: 'Log one more period start to unlock estimates.' },
  none: { label: 'Welcome', description: 'Log your last period to get started.' },
};
