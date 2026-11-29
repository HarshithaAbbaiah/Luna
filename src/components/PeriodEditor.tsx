import { useEffect, useState } from 'react';
import { Button, ConfirmDialog, Field, Modal, Notice } from './ui';
import { useToast } from './Toast';
import { ValidationError, useData } from '../state/DataContext';
import { addDays, formatLong, type ISODate } from '../lib/dates';
import { MAX_PERIOD_LENGTH } from '../lib/cycle';
import type { PeriodEntry } from '../lib/types';

/** Add or edit a period (start + optional end). */
export function PeriodEditor({ open, onClose, entry, defaultStart }: { open: boolean; onClose: () => void; entry?: PeriodEntry; defaultStart?: ISODate }) {
  const { today, savePeriod, deletePeriod } = useData();
  const toast = useToast();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setStart(entry?.start ?? defaultStart ?? today);
      setEnd(entry?.end ?? '');
      setError(undefined);
    }
  }, [open, entry, defaultStart, today]);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const warning = await savePeriod({ id: entry?.id, start, end: end || undefined });
      toast(entry ? 'Period updated' : 'Period saved');
      if (warning) toast(warning, 'info');
      onClose();
    } catch (e) {
      setError(e instanceof ValidationError ? e.message : 'Something went wrong while saving. Please try again.');
      if (!(e instanceof ValidationError)) console.error(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!entry) return;
    try {
      await deletePeriod(entry.id);
      toast('Period deleted');
      setConfirmDelete(false);
      onClose();
    } catch (e) {
      console.error(e);
      toast('Could not delete this entry.', 'error');
    }
  };

  const maxEnd = start ? (addDays(start, MAX_PERIOD_LENGTH - 1) < today ? addDays(start, MAX_PERIOD_LENGTH - 1) : today) : today;

  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={onClose}
        title={entry ? 'Edit period' : 'Log a period'}
        footer={
          <>
            {entry && (
              <Button variant="ghost" icon="trash" className="mr-auto text-[#a3383f]" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={busy || !start}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Start date">
            <input type="date" className="input" value={start} max={today} required onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="End date (optional)" hint="Leave empty if your period is still going – you can add the end date later.">
            <div className="flex gap-2">
              <input type="date" className="input" value={end} min={start} max={maxEnd} onChange={(e) => setEnd(e.target.value)} />
              {end && (
                <Button variant="ghost" size="sm" className="h-auto" onClick={() => setEnd('')}>
                  Clear
                </Button>
              )}
            </div>
          </Field>
          {start && <p className="text-sm text-muted">Starting {formatLong(start)}</p>}
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this period?"
        message="This removes the period from your history and updates your averages. Daily logs for those days are kept."
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
