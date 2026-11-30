import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { Button, Card, Chip, ConfirmDialog, IconButton, Notice, RatingScale, cx } from '../components/ui';
import { findOngoingPeriod } from '../lib/cycle';
import { addDays, formatDate, formatLong, isValidISODate, type ISODate } from '../lib/dates';
import {
  FLOWS,
  FLOW_LABELS,
  MOODS,
  MOOD_ICON,
  MOOD_LABELS,
  SYMPTOMS,
  SYMPTOM_LABELS,
  type DailyLog as Log,
  type Flow,
  type Mood,
  type Symptom,
} from '../lib/types';
import { MAX_NOTE_LENGTH } from '../lib/validation';
import { ValidationError, useData } from '../state/DataContext';
import { navigate } from '../state/router';

type Draft = Pick<Log, 'flow' | 'symptoms' | 'moods' | 'energy' | 'sleep' | 'notes'>;
const EMPTY: Draft = { symptoms: [], moods: [], notes: '' };

function toDraft(l?: Log): Draft {
  return l ? { flow: l.flow, symptoms: [...l.symptoms], moods: [...l.moods], energy: l.energy, sleep: l.sleep, notes: l.notes } : { ...EMPTY, symptoms: [], moods: [] };
}

const same = (a: Draft, b: Draft) =>
  a.flow === b.flow && a.energy === b.energy && a.sleep === b.sleep && a.notes === b.notes && [...a.symptoms].sort().join() === [...b.symptoms].sort().join() && [...a.moods].sort().join() === [...b.moods].sort().join();

const FLOW_DROPS: Record<Flow, number> = { spotting: 0, light: 1, medium: 2, heavy: 3 };

export function DailyLog({ date: routeDate }: { date?: string }) {
  const { today, logs, periods, saveLog, deleteLog, savePeriod } = useData();
  const toast = useToast();
  const date: ISODate = routeDate && isValidISODate(routeDate) && routeDate <= today ? routeDate : today;
  const existing = logs.get(date);
  const [draft, setDraft] = useState<Draft>(() => toDraft(existing));
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (routeDate && routeDate !== date) navigate({ name: 'log' });
  }, [routeDate, date]);

  useEffect(() => setDraft(toDraft(existing)), [existing, date]);

  const dirty = !same(draft, toDraft(existing));
  const ongoing = findOngoingPeriod(periods, today);
  const inPeriod = useMemo(
    () => periods.some((p) => date >= p.start && date <= (p.end ?? (p.id === ongoing?.id ? today : p.start))),
    [periods, date, ongoing, today],
  );

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const goTo = (d: ISODate) => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return;
    navigate({ name: 'log', date: d });
  };

  const save = async () => {
    setBusy(true);
    try {
      await saveLog({ date, ...draft });
      toast('Log saved');
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Could not save your log. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setConfirmClear(false);
    try {
      await deleteLog(date);
      setDraft(toDraft());
      toast('Log cleared');
    } catch {
      toast('Could not clear this log.', 'error');
    }
  };

  const addPeriodStart = async () => {
    try {
      const warning = await savePeriod({ start: date });
      toast('Period start added');
      if (warning) toast(warning, 'info');
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Could not add the period.', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Daily log" subtitle="Track how your body and mind feel each day." />

      <div className="mb-5 flex items-center justify-between gap-2 rounded-full border border-line bg-surface p-1.5 shadow-[var(--shadow-soft)] sm:max-w-md">
        <IconButton icon="chevronLeft" label="Previous day" onClick={() => goTo(addDays(date, -1))} />
        <label className="relative flex flex-1 cursor-pointer flex-col items-center">
          <span className="text-[15px] font-semibold text-ink">{date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : formatDate(date, { weekday: 'long' })}</span>
          <span className="text-xs text-muted">{formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <input
            type="date"
            aria-label="Choose date"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={date}
            max={today}
            onChange={(e) => isValidISODate(e.target.value) && goTo(e.target.value)}
          />
        </label>
        <IconButton icon="chevronRight" label="Next day" disabled={date >= today} className="disabled:opacity-30" onClick={() => goTo(addDays(date, 1))} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Menstrual flow</h2>
          <p className="mb-4 text-sm text-muted">Select none if you're not bleeding.</p>
          <div role="radiogroup" aria-label="Menstrual flow" className="grid grid-cols-4 gap-2">
            {FLOWS.map((f) => {
              const selected = draft.flow === f;
              return (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => set({ flow: selected ? undefined : f })}
                  className={cx(
                    'flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-xs font-semibold transition-all duration-200 active:scale-95 sm:text-sm',
                    selected ? 'border-rose-500 bg-rose-500 text-white' : 'border-line bg-white/60 text-ink-soft hover:border-rose-300',
                  )}
                >
                  <span className="flex h-5 items-end gap-0.5" aria-hidden="true">
                    {FLOW_DROPS[f] === 0 ? (
                      <span className={cx('h-1.5 w-1.5 rounded-full', selected ? 'bg-white' : 'bg-rose-400')} />
                    ) : (
                      Array.from({ length: FLOW_DROPS[f] }, (_, i) => (
                        <svg key={i} width="10" height="14" viewBox="0 0 10 14" className={selected ? 'fill-white' : 'fill-rose-400'}>
                          <path d="M5 0s5 5.6 5 9a5 5 0 0 1-10 0c0-3.4 5-9 5-9Z" />
                        </svg>
                      ))
                    )}
                  </span>
                  {FLOW_LABELS[f]}
                </button>
              );
            })}
          </div>
          {draft.flow && !inPeriod && draft.flow !== 'spotting' && (
            <div className="mt-4">
              <Notice>
                This day isn't part of a logged period.{' '}
                <button type="button" className="font-semibold underline" onClick={() => void addPeriodStart()}>
                  Mark it as a period start
                </button>{' '}
                so it counts toward your cycle.
              </Notice>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Mood</h2>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((m: Mood) => (
              <Chip key={m} tone="lavender" selected={draft.moods.includes(m)} onClick={() => set({ moods: toggle(draft.moods, m) })}>
                <Icon name={MOOD_ICON[m]} size={18} /> {MOOD_LABELS[m]}
              </Chip>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-semibold">Symptoms</h2>
          <div className="flex flex-wrap gap-2">
            {SYMPTOMS.map((s: Symptom) => (
              <Chip key={s} selected={draft.symptoms.includes(s)} onClick={() => set({ symptoms: toggle(draft.symptoms, s) })}>
                {SYMPTOM_LABELS[s]}
              </Chip>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Energy level</h2>
          <RatingScale name="Energy" value={draft.energy} onChange={(energy) => set({ energy })} labels={['Exhausted', 'Energised']} />
        </Card>

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Sleep quality</h2>
          <RatingScale name="Sleep quality" value={draft.sleep} onChange={(sleep) => set({ sleep })} labels={['Very poor', 'Excellent']} />
        </Card>

        <Card className="lg:col-span-2">
          <label htmlFor="notes" className="mb-3 block text-lg font-semibold font-display">
            Notes
          </label>
          <textarea
            id="notes"
            rows={4}
            maxLength={MAX_NOTE_LENGTH}
            value={draft.notes}
            onChange={(e) => set({ notes: e.target.value })}
            placeholder="Anything you'd like to remember about today…"
            className="input resize-y"
          />
          <p className="mt-1 text-right text-xs text-muted">
            {draft.notes.length}/{MAX_NOTE_LENGTH}
          </p>
        </Card>
      </div>

      <div className="sticky bottom-24 z-20 mt-6 flex items-center justify-end gap-2 lg:bottom-6">
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface/95 p-1.5 shadow-[var(--shadow-lift)] backdrop-blur">
          {existing && (
            <Button variant="ghost" icon="trash" onClick={() => setConfirmClear(true)}>
              Clear
            </Button>
          )}
          <span className="px-2 text-xs text-muted" aria-live="polite">
            {dirty ? 'Unsaved changes' : existing ? 'Saved' : ''}
          </span>
          <Button icon="check" onClick={() => void save()} disabled={busy || !dirty}>
            {busy ? 'Saving…' : 'Save log'}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear this log?"
        message={`All entries for ${formatLong(date)} will be removed. Period dates are not affected.`}
        confirmLabel="Clear log"
        danger
        onConfirm={() => void clear()}
        onCancel={() => setConfirmClear(false)}
      />
    </>
  );
}
