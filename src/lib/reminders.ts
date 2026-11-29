/**
 * Reminder planning. Luna has no server, so reminders are computed locally:
 *  - when data changes, the app stores a small schedule in IndexedDB;
 *  - due reminders are shown when the app is opened/resumed, and – where the
 *    browser supports Periodic Background Sync (installed PWAs on Chromium/Android) –
 *    by the service worker in the background.
 * This module is pure so it can run in both the page and the service worker.
 */
import { addDays, daysBetween, formatDate, type ISODate } from './dates';
import type { Predictions } from './cycle';
import type { ReminderSettings } from './types';

export interface ScheduledReminder {
  /** Unique per occurrence, so each reminder fires at most once. */
  tag: string;
  /** First day it may be shown. */
  from: ISODate;
  /** Last day it's still relevant. */
  until: ISODate;
  title: string;
  body: string;
}

export interface ReminderSchedule {
  generatedAt: number;
  items: ScheduledReminder[];
  dailyLog?: { hour: number; title: string; body: string };
}

const DISCREET = { title: 'Luna', body: 'You have a new reminder.' };

export function buildSchedule(preds: Predictions, r: ReminderSettings): ReminderSchedule {
  const items: ScheduledReminder[] = [];
  if (!r.enabled) return { generatedAt: Date.now(), items };
  const text = (title: string, body: string) => (r.discreet ? DISCREET : { title, body });

  if (r.periodReminder && preds.available) {
    for (const c of preds.cycles) {
      const from = addDays(c.periodStart, -r.periodDaysBefore);
      const when = r.periodDaysBefore === 0 ? 'today' : r.periodDaysBefore === 1 ? 'tomorrow' : `in about ${r.periodDaysBefore} days`;
      items.push({
        tag: `period-${c.periodStart}-${r.periodDaysBefore}`,
        from,
        until: c.periodStart,
        ...text('Period coming up', `Your next period is estimated ${when} (${formatDate(c.periodStart)}). This is an estimate.`),
      });
    }
  }
  if (r.fertileReminder && preds.available) {
    for (const c of preds.cycles) {
      if (!c.showFertility) continue;
      items.push({
        tag: `fertile-${c.fertileStart}`,
        from: c.fertileStart,
        until: c.fertileEnd,
        ...text('Fertile window (estimate)', `Your estimated fertile window runs ${formatDate(c.fertileStart)} – ${formatDate(c.fertileEnd)}.`),
      });
    }
  }
  return {
    generatedAt: Date.now(),
    items,
    dailyLog: r.dailyLogReminder
      ? { hour: r.dailyLogHour, ...text('How are you today?', 'Take a moment to log how you feel.') }
      : undefined,
  };
}

/** Reminders that should be shown now and haven't been shown yet. */
export function dueReminders(
  schedule: ReminderSchedule | undefined,
  today: ISODate,
  hour: number,
  shown: ReadonlySet<string>,
  loggedToday: boolean,
): ScheduledReminder[] {
  if (!schedule) return [];
  const due = schedule.items.filter((i) => today >= i.from && today <= i.until && !shown.has(i.tag));
  const d = schedule.dailyLog;
  const tag = `log-${today}`;
  if (d && hour >= d.hour && !loggedToday && !shown.has(tag)) {
    due.push({ tag, from: today, until: today, title: d.title, body: d.body });
  }
  return due;
}

/** Drop "shown" tags that refer to dates long past, to keep the record small. */
export function pruneShown(shown: string[], today: ISODate): string[] {
  return shown.filter((tag) => {
    const m = /(\d{4}-\d{2}-\d{2})/.exec(tag);
    return !m || daysBetween(m[1], today) <= 60;
  });
}
