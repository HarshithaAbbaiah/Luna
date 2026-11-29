/** Browser notification plumbing (page side). All local – no push server is involved. */
import type { Repository } from '../db/db';
import { todayISO } from './dates';
import { dueReminders, pruneShown } from './reminders';

export const PERIODIC_SYNC_TAG = 'luna-reminders';

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return notificationsSupported() ? Notification.permission : 'unsupported';
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

async function show(title: string, body: string, tag: string): Promise<void> {
  const options: NotificationOptions = { body, tag, icon: './icons/icon-192.png', badge: './icons/badge-96.png' };
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

export async function showTestNotification(): Promise<void> {
  await show('Luna', 'Notifications are working. Reminders will look like this.', 'luna-test');
}

/** Show any reminders that are due now. Safe to call often. */
export async function checkDueReminders(repo: Repository): Promise<number> {
  if (notificationPermission() !== 'granted') return 0;
  const today = todayISO();
  const [schedule, shownList, todayLog] = await Promise.all([
    repo.getMeta('schedule'),
    repo.getMeta('shownReminders'),
    repo.getLog(today),
  ]);
  const shown = new Set(shownList ?? []);
  const due = dueReminders(schedule, today, new Date().getHours(), shown, !!todayLog);
  for (const r of due) {
    await show(r.title, r.body, r.tag);
    shown.add(r.tag);
  }
  if (due.length) await repo.setMeta('shownReminders', pruneShown([...shown], today));
  return due.length;
}

interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}

/** Background checks via Periodic Background Sync (installed PWAs on Chromium). Best effort. */
export async function setBackgroundReminders(enabled: boolean): Promise<'enabled' | 'disabled' | 'unsupported'> {
  try {
    if (!('serviceWorker' in navigator)) return 'unsupported';
    const reg = await navigator.serviceWorker.ready;
    const periodic = (reg as ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager }).periodicSync;
    if (!periodic) return 'unsupported';
    if (!enabled) {
      await periodic.unregister(PERIODIC_SYNC_TAG);
      return 'disabled';
    }
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    if (status.state !== 'granted') return 'unsupported';
    await periodic.register(PERIODIC_SYNC_TAG, { minInterval: 6 * 60 * 60 * 1000 });
    return 'enabled';
  } catch {
    return 'unsupported';
  }
}
