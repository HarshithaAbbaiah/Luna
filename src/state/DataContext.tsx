import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { requestPersistentStorage } from '../lib/storage';
import { DAY_MS, SNOOZE_DAYS, isBackupDue } from '../lib/backup';
import { downloadFile } from '../lib/exportData';
import { DEMO_DB, REAL_DB, Repository } from '../db/db';
import { isDemoMode, setDemoMode } from '../db/mode';
import { computeStats, currentStatus, findOngoingPeriod, predict, type CurrentStatus, type CycleStats, type Predictions } from '../lib/cycle';
import { todayISO, type ISODate } from '../lib/dates';
import { generateDemoData } from '../lib/demo';
import { buildSchedule } from '../lib/reminders';
import { checkDueReminders } from '../lib/notify';
import { DEFAULT_SETTINGS, type DailyLog, type PeriodEntry, type Settings } from '../lib/types';
import { isEmptyLog, parseImport, sanitizeLog, validatePeriod, type ExportFile } from '../lib/validation';

export class ValidationError extends Error {}

interface DataContextValue {
  ready: boolean;
  loadError?: string;
  demo: boolean;
  today: ISODate;
  periods: PeriodEntry[];
  logs: Map<ISODate, DailyLog>;
  settings: Settings;
  stats: CycleStats;
  predictions: Predictions;
  status: CurrentStatus;
  /** Saves a new or edited period; throws ValidationError with a readable message. Returns a warning if any. */
  savePeriod(p: { id?: string; start: ISODate; end?: ISODate }): Promise<string | undefined>;
  deletePeriod(id: string): Promise<void>;
  startPeriodToday(): Promise<string | undefined>;
  endOngoingPeriod(date?: ISODate): Promise<void>;
  saveLog(log: Partial<DailyLog> & { date: ISODate }): Promise<void>;
  deleteLog(date: ISODate): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  enterDemo(): Promise<void>;
  exitDemo(): Promise<void>;
  exportJSON(): ExportFile;
  importJSON(raw: string): Promise<{ periods: number; logs: number }>;
  deleteAllData(): Promise<void>;
  /** True when a backup reminder should be shown (never in demo mode). */
  backupDue: boolean;
  /** Download a JSON backup and record it. */
  backupNow(): Promise<void>;
  /** Hide the backup reminder for a few days. */
  snoozeBackup(): Promise<void>;
}

const Ctx = createContext<DataContextValue | null>(null);

export function useData(): DataContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData must be used inside <DataProvider>');
  return v;
}

function useToday(): ISODate {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const refresh = () => setToday(todayISO());
    const id = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [demo, setDemo] = useState(isDemoMode);
  const repo = useMemo(() => new Repository(demo ? DEMO_DB : REAL_DB), [demo]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [periods, setPeriods] = useState<PeriodEntry[]>([]);
  const [logs, setLogs] = useState<Map<ISODate, DailyLog>>(new Map());
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const today = useToday();
  // Latest settings, so back-to-back updates (e.g. save + backup bookkeeping) never overwrite each other.
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const cur = settingsRef.current;
      const next: Settings = {
        ...cur,
        ...patch,
        reminders: { ...cur.reminders, ...patch.reminders },
        backup: { ...cur.backup, ...patch.backup },
      };
      if ('pin' in patch && patch.pin === undefined) delete next.pin;
      settingsRef.current = next;
      await repo.saveSettings(next);
      setSettings(next);
    },
    [repo],
  );

  /** Record that real data changed, for backup reminders. Writes only when the flag flips. */
  const markChanged = useCallback(async () => {
    if (demo) return;
    const b = settingsRef.current.backup;
    if (b.changed && b.startedAt !== undefined) return;
    try {
      await updateSettings({ backup: { ...b, changed: true, startedAt: b.startedAt ?? Date.now() } });
    } catch (e) {
      console.warn('Could not record change for backup reminder', e);
    }
  }, [demo, updateSettings]);

  const reload = useCallback(async () => {
    try {
      const [p, l, s] = await Promise.all([repo.getPeriods(), repo.getLogs(), repo.getSettings()]);
      setPeriods(p);
      setLogs(new Map(l.map((x) => [x.date, x])));
      settingsRef.current = s;
      setSettings(s);
      setLoadError(undefined);
    } catch (e) {
      console.error(e);
      setLoadError('Luna could not open its local database. Private browsing or blocked storage can cause this.');
    } finally {
      setReady(true);
    }
  }, [repo]);

  useEffect(() => {
    setReady(false);
    void reload();
  }, [reload]);

  const stats = useMemo(() => computeStats(periods, settings), [periods, settings]);
  const predictions = useMemo(() => predict(periods, stats, settings, today), [periods, stats, settings, today]);
  const status = useMemo(() => currentStatus(periods, stats, predictions, settings, today), [periods, stats, predictions, settings, today]);

  // Keep the local reminder schedule in sync (real data only – demo never notifies).
  useEffect(() => {
    if (!ready || demo) return;
    const schedule = buildSchedule(predictions, settings.reminders);
    void repo
      .setMeta('schedule', schedule)
      .then(() => checkDueReminders(repo))
      .catch((e) => console.warn('Reminder check failed', e));
  }, [ready, demo, repo, predictions, settings.reminders]);

  // Once there's real data worth protecting, ask the browser not to evict it.
  // Asked once per session; Chrome/Edge/Safari decide silently, Firefox may prompt.
  const persistAsked = useRef(false);
  const hasRealData = !demo && (periods.length > 0 || logs.size > 0);
  useEffect(() => {
    if (!ready || !hasRealData || persistAsked.current) return;
    persistAsked.current = true;
    void requestPersistentStorage();
  }, [ready, hasRealData]);

  // Data saved before backup reminders existed: start the clock now.
  useEffect(() => {
    if (ready && hasRealData && settings.backup.startedAt === undefined) void markChanged();
  }, [ready, hasRealData, settings.backup.startedAt, markChanged]);

  useEffect(() => {
    if (demo) return;
    const onVisible = () => document.visibilityState === 'visible' && void checkDueReminders(repo).catch(() => {});
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [repo, demo]);

  const savePeriod = useCallback<DataContextValue['savePeriod']>(
    async (input) => {
      const end = input.end || undefined;
      const result = validatePeriod({ ...input, end }, periods, today);
      if (result.error) throw new ValidationError(result.error);
      const entry: PeriodEntry = { id: input.id ?? crypto.randomUUID(), start: input.start, ...(end ? { end } : {}) };
      await repo.putPeriod(entry);
      setPeriods((prev) => [...prev.filter((p) => p.id !== entry.id), entry].sort((a, b) => a.start.localeCompare(b.start)));
      void markChanged();
      return result.warning;
    },
    [periods, repo, today, markChanged],
  );

  const deletePeriod = useCallback(
    async (id: string) => {
      await repo.deletePeriod(id);
      setPeriods((prev) => prev.filter((p) => p.id !== id));
      void markChanged();
    },
    [repo, markChanged],
  );

  const startPeriodToday = useCallback(() => savePeriod({ start: today }), [savePeriod, today]);

  const endOngoingPeriod = useCallback(
    async (date: ISODate = today) => {
      const ongoing = findOngoingPeriod(periods, today);
      if (!ongoing) throw new ValidationError('There is no ongoing period to end.');
      await savePeriod({ id: ongoing.id, start: ongoing.start, end: date < ongoing.start ? ongoing.start : date });
    },
    [periods, savePeriod, today],
  );

  const saveLog = useCallback<DataContextValue['saveLog']>(
    async (input) => {
      if (input.date > today) throw new ValidationError("You can't log a day in the future.");
      const clean = sanitizeLog({ ...input, updatedAt: Date.now() });
      if (isEmptyLog(clean)) {
        await repo.deleteLog(clean.date);
        setLogs((prev) => {
          const m = new Map(prev);
          m.delete(clean.date);
          return m;
        });
        void markChanged();
        return;
      }
      await repo.putLog(clean);
      setLogs((prev) => new Map(prev).set(clean.date, clean));
      void markChanged();
    },
    [repo, today, markChanged],
  );

  const deleteLog = useCallback(
    async (date: ISODate) => {
      await repo.deleteLog(date);
      setLogs((prev) => {
        const m = new Map(prev);
        m.delete(date);
        return m;
      });
      void markChanged();
    },
    [repo, markChanged],
  );

  const enterDemo = useCallback(async () => {
    const demoRepo = new Repository(DEMO_DB);
    const d = generateDemoData(todayISO(), Math.floor(Math.random() * 1e6));
    await demoRepo.replaceAll(d.periods, d.logs, d.settings);
    setDemoMode(true);
    setDemo(true);
  }, []);

  const exitDemo = useCallback(async () => {
    await new Repository(DEMO_DB).destroy();
    setDemoMode(false);
    setDemo(false);
  }, []);

  const exportJSON = useCallback((): ExportFile => {
    // PIN and backup bookkeeping are device-specific and never leave the device.
    const { pin: _pin, backup: _backup, ...rest } = settings;
    void _pin;
    void _backup;
    return {
      app: 'luna',
      version: 1,
      exportedAt: new Date().toISOString(),
      periods,
      logs: [...logs.values()].sort((a, b) => a.date.localeCompare(b.date)),
      settings: rest,
    };
  }, [periods, logs, settings]);

  const importJSON = useCallback(
    async (raw: string) => {
      const data = parseImport(raw, today);
      // Keep the current PIN, if any – an import must not lock the user out or remove their lock.
      const cur = settingsRef.current;
      // The data just came from a backup file, so it counts as backed up (no reminder until it changes).
      const merged: Settings = {
        ...data.settings,
        pin: cur.pin,
        autoLockMinutes: cur.autoLockMinutes,
        backup: { ...cur.backup, changed: false, startedAt: cur.backup.startedAt ?? Date.now(), snoozedUntil: undefined },
      };
      if (!merged.pin) delete merged.pin;
      await repo.replaceAll(data.periods, data.logs, merged);
      await reload();
      return { periods: data.periods.length, logs: data.logs.length };
    },
    [repo, reload, today],
  );

  const backupDue = useMemo(
    () => ready && !demo && isBackupDue(settings.backup, Date.now()),
    // `today` is a dependency so this re-evaluates at least daily while the app stays open.
    [ready, demo, settings.backup, today],
  );

  const backupNow = useCallback(async () => {
    const stamp = todayISO();
    downloadFile(`luna-backup-${stamp}.json`, JSON.stringify(exportJSON(), null, 2), 'application/json');
    if (demo) return;
    await updateSettings({ backup: { ...settingsRef.current.backup, lastAt: Date.now(), changed: false, snoozedUntil: undefined } });
  }, [demo, exportJSON, updateSettings]);

  const snoozeBackup = useCallback(
    () => updateSettings({ backup: { ...settingsRef.current.backup, snoozedUntil: Date.now() + SNOOZE_DAYS * DAY_MS } }),
    [updateSettings],
  );

  const deleteAllData = useCallback(async () => {
    await new Repository(REAL_DB).destroy();
    await new Repository(DEMO_DB).destroy();
    setDemoMode(false);
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      /* ignore */
    }
    if ('caches' in window) {
      // Cached app files contain no personal data, but clear them for a truly fresh start.
      for (const key of await caches.keys()) await caches.delete(key);
    }
  }, []);

  const value: DataContextValue = {
    ready,
    loadError,
    demo,
    today,
    periods,
    logs,
    settings,
    stats,
    predictions,
    status,
    savePeriod,
    deletePeriod,
    startPeriodToday,
    endOngoingPeriod,
    saveLog,
    deleteLog,
    updateSettings,
    enterDemo,
    exitDemo,
    exportJSON,
    importJSON,
    deleteAllData,
    backupDue,
    backupNow,
    snoozeBackup,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
