import { addDays, eachDay, makeISO, monthKey, shiftMonth, yearMonthOf, type ISODate } from './dates';
import { findOngoingPeriod, mean, sortPeriods } from './cycle';
import { MOODS, SYMPTOMS, type DailyLog, type Mood, type PeriodEntry, type Symptom } from './types';

export interface MonthStat {
  key: string; // YYYY-MM
  year: number;
  month0: number;
  periodDays: number;
  periodsStarted: number;
  daysLogged: number;
  avgEnergy?: number;
  avgSleep?: number;
  topSymptom?: Symptom;
  topMood?: Mood;
}

const round1 = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10);

/** Dates that were actually period days (recorded spans only; an ongoing period counts up to today). */
export function recordedPeriodDays(periods: PeriodEntry[], today: ISODate): Set<ISODate> {
  const days = new Set<ISODate>();
  const ongoing = findOngoingPeriod(periods, today);
  for (const p of sortPeriods(periods)) {
    const end = p.end ?? (ongoing?.id === p.id ? today : p.start);
    for (const d of eachDay(p.start, end)) days.add(d);
  }
  return days;
}

function topOf<T extends string>(counts: Map<T, number>): T | undefined {
  let best: T | undefined;
  let max = 0;
  for (const [k, v] of counts) if (v > max) [best, max] = [k, v];
  return best;
}

export function monthlyStats(periods: PeriodEntry[], logs: DailyLog[], today: ISODate, months = 6): MonthStat[] {
  const periodDays = recordedPeriodDays(periods, today);
  const { year, month0 } = yearMonthOf(today);
  const out: MonthStat[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const m = shiftMonth(year, month0, -i);
    const key = monthKey(makeISO(m.year, m.month0, 1));
    const monthLogs = logs.filter((l) => monthKey(l.date) === key);
    const sym = new Map<Symptom, number>();
    const mood = new Map<Mood, number>();
    for (const l of monthLogs) {
      l.symptoms.forEach((s) => sym.set(s, (sym.get(s) ?? 0) + 1));
      l.moods.forEach((s) => mood.set(s, (mood.get(s) ?? 0) + 1));
    }
    out.push({
      key,
      year: m.year,
      month0: m.month0,
      periodDays: [...periodDays].filter((d) => monthKey(d) === key).length,
      periodsStarted: periods.filter((p) => monthKey(p.start) === key).length,
      daysLogged: monthLogs.length,
      avgEnergy: round1(mean(monthLogs.flatMap((l) => (l.energy ? [l.energy] : [])))),
      avgSleep: round1(mean(monthLogs.flatMap((l) => (l.sleep ? [l.sleep] : [])))),
      topSymptom: topOf(sym),
      topMood: topOf(mood),
    });
  }
  return out;
}

export function symptomFrequency(logs: DailyLog[]): { symptom: Symptom; count: number }[] {
  return SYMPTOMS.map((symptom) => ({ symptom, count: logs.filter((l) => l.symptoms.includes(symptom)).length }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function moodFrequency(logs: DailyLog[]): { mood: Mood; count: number }[] {
  return MOODS.map((mood) => ({ mood, count: logs.filter((l) => l.moods.includes(mood)).length }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Logs within the last `days` days, inclusive of today. */
export function recentLogs(logs: DailyLog[], today: ISODate, days: number): DailyLog[] {
  const from = addDays(today, -(days - 1));
  return logs.filter((l) => l.date >= from && l.date <= today);
}
