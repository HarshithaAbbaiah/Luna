/// <reference lib="webworker" />
/**
 * Luna service worker: precaches the app for full offline use and shows locally
 * computed reminders. It never makes network requests with user data.
 */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { REAL_DB, Repository } from './db/db';
import { todayISO } from './lib/dates';
import { dueReminders, pruneShown } from './lib/reminders';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

self.skipWaiting();
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// Serve the app shell for navigations while offline.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

async function checkReminders(): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const repo = new Repository(REAL_DB);
  const settings = await repo.getSettings();
  if (!settings.reminders.enabled) return;
  const today = todayISO();
  const [schedule, shownList, todayLog] = await Promise.all([repo.getMeta('schedule'), repo.getMeta('shownReminders'), repo.getLog(today)]);
  const shown = new Set(shownList ?? []);
  const due = dueReminders(schedule, today, new Date().getHours(), shown, !!todayLog);
  for (const r of due) {
    await self.registration.showNotification(r.title, { body: r.body, tag: r.tag, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png' });
    shown.add(r.tag);
  }
  if (due.length) await repo.setMeta('shownReminders', pruneShown([...shown], today));
}

interface PeriodicSyncEvent extends ExtendableEvent {
  tag: string;
}

self.addEventListener('periodicsync', ((event: PeriodicSyncEvent) => {
  if (event.tag === 'luna-reminders') event.waitUntil(checkReminders());
}) as EventListener);

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = all[0] as WindowClient | undefined;
      if (existing) await existing.focus();
      else await self.clients.openWindow(self.registration.scope);
    })(),
  );
});
