import { useState } from 'react';
import { Icon } from './Icon';
import { useToast } from './Toast';
import { Button } from './ui';
import { daysSinceBackup } from '../lib/backup';
import { useData } from '../state/DataContext';

/** Gentle card on Home when a backup is due. */
export function BackupReminder() {
  const { backupDue, backupNow, snoozeBackup, settings } = useData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!backupDue) return null;

  const days = daysSinceBackup(settings.backup, Date.now());
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
    } catch (e) {
      console.error(e);
      toast('Something went wrong. Please try again from Settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="backup-reminder-title" className="animate-fade-up mb-5 flex flex-col gap-4 rounded-[var(--radius-card)] border border-lavender-200 bg-lavender-50 p-5 sm:flex-row sm:items-center">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-lavender-600 shadow-sm">
        <Icon name="download" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="backup-reminder-title" className="text-lg font-semibold text-ink">
          {days === undefined ? 'Time for your first backup' : `It's been ${days} days since your last backup`}
        </h2>
        <p className="mt-0.5 text-sm text-ink-soft">Your data lives only on this device. A backup file lets you restore it if your phone is lost or the browser is cleared.</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(snoozeBackup, 'We’ll remind you in a few days')}>
          Remind me later
        </Button>
        <Button variant="primary" size="sm" icon="download" disabled={busy} onClick={() => void run(backupNow, 'Backup downloaded – keep it somewhere private')}>
          Back up now
        </Button>
      </div>
    </section>
  );
}
