/**
 * Local persistence (IndexedDB). Nothing here ever leaves the device.
 *
 * Real data lives in the "luna" database. Demo mode uses a completely separate
 * "luna-demo" database, so sample data can never mix with real entries.
 */
import { openDB, deleteDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DailyLog, PeriodEntry, Settings } from '../lib/types';
import { DEFAULT_SETTINGS } from '../lib/types';
import type { ReminderSchedule } from '../lib/reminders';
import { sanitizeBackup } from '../lib/backup';

export const REAL_DB = 'luna';
export const DEMO_DB = 'luna-demo';
const VERSION = 1;

interface MetaValues {
  settings: Settings;
  schedule: ReminderSchedule;
  shownReminders: string[];
}

interface LunaSchema extends DBSchema {
  periods: { key: string; value: PeriodEntry; indexes: { byStart: string } };
  logs: { key: string; value: DailyLog };
  meta: { key: keyof MetaValues; value: MetaValues[keyof MetaValues] };
}

export type LunaDB = IDBPDatabase<LunaSchema>;

const cache = new Map<string, Promise<LunaDB>>();

export function openLunaDB(name: string = REAL_DB): Promise<LunaDB> {
  let p = cache.get(name);
  if (!p) {
    p = openDB<LunaSchema>(name, VERSION, {
      upgrade(db) {
        const periods = db.createObjectStore('periods', { keyPath: 'id' });
        periods.createIndex('byStart', 'start');
        db.createObjectStore('logs', { keyPath: 'date' });
        db.createObjectStore('meta');
      },
      blocking() {
        // Another tab wants to upgrade/delete – close so it can proceed.
        void p?.then((db) => db.close());
        cache.delete(name);
      },
    });
    cache.set(name, p);
    p.catch(() => cache.delete(name));
  }
  return p;
}

export class Repository {
  constructor(public readonly dbName: string) {}

  private db() {
    return openLunaDB(this.dbName);
  }

  async getPeriods(): Promise<PeriodEntry[]> {
    return (await this.db()).getAllFromIndex('periods', 'byStart');
  }

  async putPeriod(p: PeriodEntry): Promise<void> {
    const clean: PeriodEntry = { id: p.id, start: p.start };
    if (p.end) clean.end = p.end;
    await (await this.db()).put('periods', clean);
  }

  async deletePeriod(id: string): Promise<void> {
    await (await this.db()).delete('periods', id);
  }

  async getLogs(): Promise<DailyLog[]> {
    return (await this.db()).getAll('logs');
  }

  async getLog(date: string): Promise<DailyLog | undefined> {
    return (await this.db()).get('logs', date);
  }

  async putLog(log: DailyLog): Promise<void> {
    await (await this.db()).put('logs', log);
  }

  async deleteLog(date: string): Promise<void> {
    await (await this.db()).delete('logs', date);
  }

  async getSettings(): Promise<Settings> {
    const s = (await (await this.db()).get('meta', 'settings')) as Settings | undefined;
    return { ...DEFAULT_SETTINGS, ...s, reminders: { ...DEFAULT_SETTINGS.reminders, ...s?.reminders }, backup: sanitizeBackup(s?.backup) };
  }

  async saveSettings(s: Settings): Promise<void> {
    await (await this.db()).put('meta', s, 'settings');
  }

  async getMeta<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | undefined> {
    return (await (await this.db()).get('meta', key)) as MetaValues[K] | undefined;
  }

  async setMeta<K extends keyof MetaValues>(key: K, value: MetaValues[K]): Promise<void> {
    await (await this.db()).put('meta', value, key);
  }

  /** Replace all periods and logs atomically (used by import and demo seeding). */
  async replaceAll(periods: PeriodEntry[], logs: DailyLog[], settings?: Settings): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(['periods', 'logs', 'meta'], 'readwrite');
    await Promise.all([tx.objectStore('periods').clear(), tx.objectStore('logs').clear()]);
    for (const p of periods) await tx.objectStore('periods').put(p);
    for (const l of logs) await tx.objectStore('logs').put(l);
    if (settings) await tx.objectStore('meta').put(settings, 'settings');
    await tx.done;
  }

  /** Permanently delete the whole database. */
  async destroy(): Promise<void> {
    const p = cache.get(this.dbName);
    cache.delete(this.dbName);
    if (p) (await p).close();
    await deleteDB(this.dbName);
  }
}
