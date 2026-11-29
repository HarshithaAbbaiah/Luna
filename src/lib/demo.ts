/** Sample data for the optional demo mode only. Never written to the real database. */
import { addDays, daysBetween, type ISODate } from './dates';
import { DEFAULT_SETTINGS, MOODS, SYMPTOMS, type DailyLog, type Flow, type PeriodEntry, type Settings } from './types';

/** Small deterministic PRNG (mulberry32) so demo data is stable for a given seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoData(today: ISODate, seed = 42): { periods: PeriodEntry[]; logs: DailyLog[]; settings: Settings } {
  const rand = seededRandom(seed);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];

  // Build 9 cycles backwards from a recent start, with natural variation (26–33 days).
  const lengths = Array.from({ length: 9 }, () => int(26, 33));
  const lastStart = addDays(today, -int(8, 14));
  const starts: ISODate[] = [lastStart];
  for (const len of lengths) starts.unshift(addDays(starts[0], -len));

  const periods: PeriodEntry[] = [];
  const logs: DailyLog[] = [];
  const flowsByDay: Flow[] = ['medium', 'heavy', 'medium', 'light', 'light', 'spotting', 'spotting'];

  starts.forEach((start, i) => {
    const len = int(4, 6);
    const end = addDays(start, len - 1);
    periods.push({ id: `demo-${i}`, start, end: end <= today ? end : undefined });
    for (let d = 0; d < len; d++) {
      const date = addDays(start, d);
      if (date > today) break;
      const symptoms = new Set<(typeof SYMPTOMS)[number]>();
      if (d < 2 && rand() < 0.8) symptoms.add('cramps');
      if (rand() < 0.4) symptoms.add('fatigue');
      if (rand() < 0.3) symptoms.add('backPain');
      if (rand() < 0.2) symptoms.add('headache');
      logs.push({
        date,
        flow: flowsByDay[Math.min(d, flowsByDay.length - 1)],
        symptoms: [...symptoms],
        moods: [pick(['calm', 'irritated', 'sad', 'calm'] as const)],
        energy: int(1, 3),
        sleep: int(2, 4),
        notes: d === 0 && i === starts.length - 1 ? 'Demo note: took it easy today.' : '',
        updatedAt: Date.now(),
      });
    }
    // A few mid-cycle and premenstrual logs.
    const next = starts[i + 1];
    if (next) {
      const span = daysBetween(start, next);
      for (const offset of [len + 3, Math.round(span / 2), span - 3, span - 1]) {
        const date = addDays(start, offset);
        if (date > today || logs.some((l) => l.date === date)) continue;
        const pre = offset >= span - 3;
        const symptoms = new Set<(typeof SYMPTOMS)[number]>();
        if (pre && rand() < 0.6) symptoms.add('bloating');
        if (pre && rand() < 0.5) symptoms.add('breastTenderness');
        if (pre && rand() < 0.35) symptoms.add('acne');
        logs.push({
          date,
          symptoms: [...symptoms],
          moods: [pre ? pick(['anxious', 'irritated', 'calm'] as const) : pick(MOODS)],
          energy: pre ? int(2, 3) : int(3, 5),
          sleep: int(2, 5),
          notes: '',
          updatedAt: Date.now(),
        });
      }
    }
  });

  return { periods, logs, settings: { ...DEFAULT_SETTINGS, onboarded: true } };
}
