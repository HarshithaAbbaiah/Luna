import { describe, expect, it } from 'vitest';
import {
  buildCycles,
  classifyDays,
  classifyRegularity,
  computeStats,
  currentStatus,
  findOngoingPeriod,
  predict,
  stdDev,
} from './cycle';
import { addDays } from './dates';
import { DEFAULT_SETTINGS, type PeriodEntry, type Settings } from './types';

const S: Settings = { ...DEFAULT_SETTINGS };
let n = 0;
const P = (start: string, end?: string): PeriodEntry => ({ id: `p${n++}`, start, ...(end ? { end } : {}) });

/** Periods with the given cycle lengths, starting at `first`, each lasting `len` days. */
function series(first: string, lengths: number[], len = 5): PeriodEntry[] {
  const out: PeriodEntry[] = [];
  let s = first;
  for (let i = 0; i <= lengths.length; i++) {
    out.push(P(s, addDays(s, len - 1)));
    if (i < lengths.length) s = addDays(s, lengths[i]);
  }
  return out;
}

describe('buildCycles', () => {
  it('measures cycles between consecutive starts, regardless of input order', () => {
    const cycles = buildCycles([P('2026-03-01'), P('2026-01-01', '2026-01-05'), P('2026-01-31')]);
    expect(cycles.map((c) => c.length)).toEqual([30, 29]);
    expect(cycles[0].periodLength).toBe(5);
  });
  it('flags implausible cycles as excluded', () => {
    const cycles = buildCycles([P('2026-01-01'), P('2026-01-08'), P('2026-06-01')]);
    expect(cycles.map((c) => c.included)).toEqual([false, false]);
  });
});

describe('computeStats', () => {
  it('has no prediction basis with a single period and no typical length set', () => {
    const s = computeStats([P('2026-11-01', '2026-11-05')], S);
    expect(s.predictionLength).toBeUndefined();
    expect(s.predictionSource).toBe('none');
    expect(s.averagePeriodLength).toBe(5);
  });
  it('falls back to the user-entered typical cycle length, never a hard-coded 28', () => {
    const s = computeStats([P('2026-11-01')], { typicalCycleLength: 33 });
    expect(s.predictionLength).toBe(33);
    expect(s.predictionSource).toBe('settings');
    expect(s.confidence).toBe('low');
  });
  it('averages real cycle lengths', () => {
    const s = computeStats(series('2026-01-01', [30, 32, 31]), S);
    expect(s.averageCycleLength).toBe(31);
    expect(s.predictionLength).toBe(31);
    expect(s.shortestCycle).toBe(30);
    expect(s.longestCycle).toBe(32);
    expect(s.predictionSource).toBe('history');
  });
  it('bases predictions on the most recent 6 valid cycles', () => {
    const s = computeStats(series('2025-01-01', [40, 40, 40, 26, 26, 26, 26, 26, 26]), S);
    expect(s.predictionLength).toBe(26);
    expect(s.averageCycleLength).toBe(30.7);
  });
  it('ignores outlier cycles (e.g. a missed log) in averages', () => {
    const s = computeStats(series('2025-01-01', [29, 120, 30]), S);
    expect(s.validCycleCount).toBe(2);
    expect(s.averageCycleLength).toBe(29.5);
  });
  it('averages only recorded period lengths', () => {
    const s = computeStats([P('2026-01-01', '2026-01-04'), P('2026-01-30'), P('2026-02-28', '2026-03-05')], S);
    expect(s.averagePeriodLength).toBe(5); // (4 + 6) / 2
  });
});

describe('regularity', () => {
  it('needs at least 3 cycles', () => {
    expect(classifyRegularity([28, 29]).regularity).toBe('insufficient');
  });
  it('classifies by the spread between shortest and longest cycle', () => {
    expect(classifyRegularity([27, 30, 33]).regularity).toBe('regular');
    expect(classifyRegularity([25, 30, 40]).regularity).toBe('somewhat-irregular');
    expect(classifyRegularity([22, 30, 50]).regularity).toBe('irregular');
  });
  it('computes standard deviation', () => {
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  });
});

describe('predict', () => {
  const periods = series('2026-07-01', [30, 30, 30], 5); // starts Jul 1, Jul 31, Aug 30, Sep 29
  const stats = computeStats(periods, S);

  it('predicts the next period from the last start + average cycle', () => {
    const p = predict(periods, stats, S, '2026-10-10');
    expect(p.available).toBe(true);
    expect(p.nextPeriod).toBe('2026-10-29');
    expect(p.daysUntilNext).toBe(19);
    expect(p.lateDays).toBe(0);
  });
  it('estimates ovulation as next period minus luteal phase, and a 7-day fertile window', () => {
    const p = predict(periods, stats, S, '2026-10-05');
    expect(p.ovulation).toBe('2026-10-15');
    expect(p.fertileStart).toBe('2026-10-10');
    expect(p.fertileEnd).toBe('2026-10-16');
  });
  it('moves on to the next cycle\'s fertile window once this one has passed', () => {
    const p = predict(periods, stats, S, '2026-10-20');
    expect(p.ovulation).toBe('2026-11-14');
  });
  it('respects a custom luteal phase length', () => {
    const p = predict(periods, stats, { ...S, lutealLength: 12 }, '2026-10-05');
    expect(p.ovulation).toBe('2026-10-17');
  });
  it('reports late periods and re-anchors future predictions on today', () => {
    const p = predict(periods, stats, S, '2026-11-02');
    expect(p.lateDays).toBe(4);
    expect(p.nextPeriod).toBe('2026-11-02');
    expect(p.cycles[0].showFertility).toBe(false);
    expect(p.cycles[1].periodStart).toBe('2026-12-02');
  });
  it('predicts across a year boundary', () => {
    const ps = series('2026-10-01', [31, 31], 4); // Oct 1, Nov 1, Dec 2
    const p = predict(ps, computeStats(ps, S), S, '2026-12-20');
    expect(p.nextPeriod).toBe('2027-01-02');
    expect(p.cycles[1].periodStart).toBe('2027-02-02');
  });
  it('is unavailable without data, and says why', () => {
    expect(predict([], computeStats([], S), S, '2026-10-10').reason).toBe('no-periods');
    const one = [P('2026-10-01', '2026-10-04')];
    expect(predict(one, computeStats(one, S), S, '2026-10-10').reason).toBe('need-more-data');
  });
  it('stops predicting when the last logged period is very old', () => {
    const p = predict(periods, stats, S, '2027-06-01');
    expect(p.available).toBe(false);
    expect(p.reason).toBe('stale');
  });
  it('gives an uncertainty range for variable cycles', () => {
    const ps = series('2026-01-01', [26, 34, 27, 33, 30]);
    const p = predict(ps, computeStats(ps, S), S, addDays(ps[ps.length - 1].start, 10));
    expect(p.nextPeriodEarliest! < p.nextPeriod!).toBe(true);
    expect(p.nextPeriodLatest! > p.nextPeriod!).toBe(true);
  });
  it('predicts predicted-period length from the average recorded period length', () => {
    const p = predict(periods, stats, S, '2026-10-10');
    expect(p.cycles[0].periodEnd).toBe('2026-11-02');
  });
});

describe('currentStatus', () => {
  const periods = series('2026-07-01', [30, 30, 30], 5);
  const stats = computeStats(periods, S);
  const status = (today: string, ps = periods) => {
    const st = computeStats(ps, S);
    return currentStatus(ps, st, predict(ps, st, S, today), S, today);
  };
  it('computes cycle day (day 1 = period start)', () => {
    expect(status('2026-09-29').cycleDay).toBe(1);
    expect(status('2026-10-10').cycleDay).toBe(12);
    expect(stats.predictionLength).toBe(30);
  });
  it('identifies each phase', () => {
    expect(status('2026-10-01').phase).toBe('menstrual');
    expect(status('2026-10-06').phase).toBe('follicular');
    expect(status('2026-10-11').phase).toBe('fertile');
    expect(status('2026-10-15').phase).toBe('ovulation');
    expect(status('2026-10-20').phase).toBe('luteal');
    expect(status('2026-11-01').phase).toBe('late');
  });
  it('treats a recent period without an end date as ongoing', () => {
    const ps = [...periods.slice(0, 3), P('2026-09-29')];
    expect(findOngoingPeriod(ps, '2026-10-02')?.start).toBe('2026-09-29');
    const s = status('2026-10-02', ps);
    expect(s.phase).toBe('menstrual');
    expect(s.periodDay).toBe(4);
    expect(findOngoingPeriod(ps, '2026-11-10')).toBeUndefined();
    // Day 10 still ongoing, day 11 no longer (end simply wasn't recorded).
    expect(findOngoingPeriod(ps, '2026-10-08')?.start).toBe('2026-09-29');
    expect(findOngoingPeriod(ps, '2026-10-09')).toBeUndefined();
  });
  it('handles no data and insufficient data', () => {
    expect(status('2026-10-01', []).phase).toBe('none');
    expect(status('2026-10-20', [P('2026-10-01', '2026-10-05')]).phase).toBe('unknown');
  });
});

describe('classifyDays', () => {
  const periods = series('2026-07-01', [30, 30, 30], 5);
  const stats = computeStats(periods, S);
  const today = '2026-10-10';
  const preds = predict(periods, stats, S, today);
  const map = classifyDays(periods, stats, preds, S, today, '2026-09-01', '2026-11-30');

  it('marks recorded period days', () => {
    expect(map.get('2026-09-29')?.period).toBe(true);
    expect(map.get('2026-10-03')?.period).toBe(true);
    expect(map.get('2026-10-04')?.period).toBeFalsy();
  });
  it('marks predicted periods separately from actual ones', () => {
    expect(map.get('2026-10-29')?.predictedPeriod).toBe(true);
    expect(map.get('2026-10-29')?.period).toBe(false);
    expect(map.get('2026-11-28')?.predictedPeriod).toBe(true);
  });
  it('marks fertile window and ovulation', () => {
    expect(map.get('2026-10-15')?.ovulation).toBe(true);
    expect(map.get('2026-10-10')?.fertile).toBe(true);
    expect(map.get('2026-10-17')?.fertile).toBeFalsy();
  });
  it('hides fertility when the user turns it off', () => {
    const m = classifyDays(periods, stats, preds, { ...S, showFertility: false }, today, '2026-10-01', '2026-10-31');
    expect([...m.values()].some((k) => k.fertile || k.ovulation)).toBe(false);
  });
  it('marks estimated days for a past period with no end date', () => {
    const ps = [P('2026-08-01'), ...series('2026-08-31', [30], 4)];
    const st = computeStats(ps, S);
    const m = classifyDays(ps, st, predict(ps, st, S, today), S, today, '2026-08-01', '2026-08-31');
    expect(m.get('2026-08-01')?.periodEstimated).toBe(false);
    expect(m.get('2026-08-03')?.periodEstimated).toBe(true);
    expect(m.get('2026-08-05')).toBeUndefined();
  });
});
