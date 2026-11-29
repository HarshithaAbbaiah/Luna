import { useMemo, useRef, useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { PeriodEditor } from '../components/PeriodEditor';
import { useToast } from '../components/Toast';
import { Button, Card, EmptyState, EstimateTag, IconButton, Modal, SectionTitle, cx } from '../components/ui';
import { classifyDays, findOngoingPeriod, periodLength, sortPeriods, type DayKind } from '../lib/cycle';
import {
  daysBetween,
  formatDate,
  formatLong,
  formatMonthYear,
  makeISO,
  monthGrid,
  shiftMonth,
  weekdayLabels,
  yearMonthOf,
  type ISODate,
} from '../lib/dates';
import { FLOW_LABELS, MOOD_LABELS, SYMPTOM_LABELS, type PeriodEntry } from '../lib/types';
import { ValidationError, useData } from '../state/DataContext';
import { navigate } from '../state/router';

function describe(kind: DayKind | undefined): string[] {
  if (!kind) return [];
  const out: string[] = [];
  if (kind.period) out.push(kind.periodEstimated ? 'period (estimated end)' : 'period');
  if (kind.predictedPeriod) out.push('predicted period');
  if (kind.ovulation) out.push('estimated ovulation');
  else if (kind.fertile) out.push('estimated fertile window');
  return out;
}

function Legend({ showFertility }: { showFertility: boolean }) {
  const item = (swatch: string, label: string) => (
    <span className="flex items-center gap-2">
      <span className={cx('h-4 w-4 shrink-0 rounded-full', swatch)} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-soft">
      {item('bg-rose-500', 'Period')}
      {item('border-2 border-dashed border-rose-400 bg-rose-50', 'Predicted period')}
      {showFertility && item('bg-lavender-100 border border-lavender-200', 'Fertile window (est.)')}
      {showFertility && item('bg-lavender-100 border-2 border-lavender-500', 'Ovulation (est.)')}
      <span className="flex items-center gap-2">
        <span className="flex h-4 w-4 items-end justify-center">
          <span className="h-1.5 w-1.5 rounded-full bg-ink-soft" />
        </span>
        Daily log
      </span>
    </div>
  );
}

export function CalendarPage() {
  const data = useData();
  const { today, periods, logs, stats, predictions, settings, savePeriod } = data;
  const toast = useToast();
  const [view, setView] = useState(() => yearMonthOf(today));
  const [selected, setSelected] = useState<ISODate>();
  const [editor, setEditor] = useState<{ open: boolean; entry?: PeriodEntry; defaultStart?: ISODate }>({ open: false });
  const touchX = useRef<number | null>(null);

  const grid = useMemo(() => monthGrid(view.year, view.month0, settings.weekStartsOn), [view, settings.weekStartsOn]);
  const kinds = useMemo(
    () => classifyDays(periods, stats, predictions, settings, today, grid[0], grid[grid.length - 1]),
    [periods, stats, predictions, settings, today, grid],
  );
  const monthPrefix = makeISO(view.year, view.month0, 1).slice(0, 7);
  const ongoing = findOngoingPeriod(periods, today);
  const history = useMemo(() => sortPeriods(periods).reverse(), [periods]);

  const go = (delta: number) => setView((v) => shiftMonth(v.year, v.month0, delta));
  const periodCovering = (d: ISODate) =>
    periods.find((p) => {
      const end = p.end ?? (ongoing?.id === p.id ? today : p.start);
      return d >= p.start && d <= end;
    });

  const sel = selected;
  const selKind = sel ? kinds.get(sel) : undefined;
  const selPeriod = sel ? periodCovering(sel) : undefined;
  const selLog = sel ? logs.get(sel) : undefined;

  const markEnd = async (d: ISODate) => {
    if (!ongoing) return;
    try {
      await savePeriod({ id: ongoing.id, start: ongoing.start, end: d });
      toast('Period end saved');
      setSelected(undefined);
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Could not save.', 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Tap a day to log or edit."
        action={
          <Button icon="plus" onClick={() => setEditor({ open: true })}>
            Add period
          </Button>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="!p-4 sm:!p-6">
          <div className="mb-4 flex items-center justify-between">
            <IconButton icon="chevronLeft" label="Previous month" onClick={() => go(-1)} />
            <div className="text-center">
              <h2 className="text-xl font-semibold" aria-live="polite">
                {formatMonthYear(view.year, view.month0)}
              </h2>
              {monthPrefix !== today.slice(0, 7) && (
                <button type="button" className="text-xs font-medium text-rose-600 hover:underline" onClick={() => setView(yearMonthOf(today))}>
                  Back to today
                </button>
              )}
            </div>
            <IconButton icon="chevronRight" label="Next month" onClick={() => go(1)} />
          </div>

          <div
            className="select-none"
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
              touchX.current = null;
            }}
          >
            <div className="mb-1 grid grid-cols-7 text-center text-xs font-semibold text-muted" aria-hidden="true">
              {weekdayLabels(settings.weekStartsOn).map((d, i) => (
                <span key={i} className="py-1.5">
                  {d}
                </span>
              ))}
            </div>
            <div role="grid" aria-label={formatMonthYear(view.year, view.month0)} className="grid grid-cols-7 gap-y-1.5">
              {grid.map((d) => {
                const k = kinds.get(d);
                const inMonth = d.startsWith(monthPrefix);
                const isToday = d === today;
                const logged = logs.has(d);
                const labels = describe(k);
                return (
                  <div key={d} role="gridcell" className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setSelected(d)}
                      aria-label={`${formatLong(d)}${isToday ? ', today' : ''}${labels.length ? `, ${labels.join(', ')}` : ''}${logged ? ', has log' : ''}`}
                      className={cx(
                        'relative flex aspect-square w-full max-w-12 flex-col items-center justify-center rounded-full text-sm font-medium transition-all duration-200 hover:scale-105 active:scale-95',
                        !inMonth && 'opacity-35',
                        k?.period && !k.periodEstimated && 'bg-rose-500 text-white',
                        k?.period && k.periodEstimated && 'bg-rose-300 text-white',
                        k?.predictedPeriod && 'border-2 border-dashed border-rose-400 bg-rose-50 text-rose-600',
                        k?.fertile && !k.ovulation && 'bg-lavender-100 text-lavender-600',
                        k?.ovulation && 'border-2 border-lavender-500 bg-lavender-100 text-lavender-600',
                        !k?.period && !k?.predictedPeriod && !k?.fertile && !k?.ovulation && 'text-ink hover:bg-cream-deep',
                        isToday && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                      )}
                    >
                      <span className={cx(isToday && 'font-bold')}>{Number(d.slice(8))}</span>
                      {logged && <span className={cx('absolute bottom-1.5 h-1 w-1 rounded-full', k?.period ? 'bg-white' : 'bg-ink-soft')} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-5 border-t border-line/70 pt-4">
            <Legend showFertility={settings.showFertility} />
            <p className="mt-3 text-xs text-muted">Predicted periods, fertile window and ovulation are estimates based on your recorded cycles.</p>
          </div>
        </Card>

        <Card>
          <SectionTitle>Period history</SectionTitle>
          {history.length === 0 ? (
            <EmptyState icon="drop" title="No periods yet" action={<Button onClick={() => setEditor({ open: true })}>Log a period</Button>}>
              Logged periods appear here. You can edit or delete them any time.
            </EmptyState>
          ) : (
            <ul className="-mx-2 divide-y divide-line/60">
              {history.map((p, i) => {
                const len = periodLength(p);
                const prev = history[i + 1];
                const cycle = prev ? daysBetween(prev.start, p.start) : undefined;
                return (
                  <li key={p.id} className="flex items-center gap-3 px-2 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                      <Icon name="drop" size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink">
                        {formatDate(p.start, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {p.end && ` – ${formatDate(p.end, { day: 'numeric', month: 'short' })}`}
                      </p>
                      <p className="text-xs text-muted">
                        {p.id === ongoing?.id ? 'In progress' : len ? `${len} ${len === 1 ? 'day' : 'days'}` : 'End not recorded'}
                        {cycle !== undefined && ` · ${cycle}-day cycle`}
                      </p>
                    </div>
                    <IconButton icon="edit" label={`Edit period starting ${formatLong(p.start)}`} onClick={() => setEditor({ open: true, entry: p })} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Modal open={!!sel && !editor.open} onClose={() => setSelected(undefined)} title={sel ? formatDate(sel, { weekday: 'long', day: 'numeric', month: 'long' }) : ''}>
        {sel && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {selKind?.period && <span className="rounded-full bg-rose-100 px-3 py-1 text-sm font-medium text-rose-700">Period day{selKind.periodEstimated ? ' (estimated)' : ''}</span>}
              {selKind?.predictedPeriod && (
                <span className="flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1 text-sm font-medium text-rose-600">
                  Predicted period <EstimateTag />
                </span>
              )}
              {selKind?.ovulation && (
                <span className="flex items-center gap-2 rounded-full bg-lavender-100 px-3 py-1 text-sm font-medium text-lavender-600">
                  Ovulation <EstimateTag />
                </span>
              )}
              {selKind?.fertile && !selKind.ovulation && (
                <span className="flex items-center gap-2 rounded-full bg-lavender-100 px-3 py-1 text-sm font-medium text-lavender-600">
                  Fertile window <EstimateTag />
                </span>
              )}
              {!selKind && <span className="text-sm text-muted">Nothing recorded for this day.</span>}
            </div>

            {selLog && (
              <div className="rounded-2xl bg-cream-deep/60 p-4 text-sm text-ink-soft">
                <p className="label-eyebrow mb-1.5">Daily log</p>
                {[
                  selLog.flow && `${FLOW_LABELS[selLog.flow]} flow`,
                  ...selLog.symptoms.map((s) => SYMPTOM_LABELS[s]),
                  ...selLog.moods.map((m) => MOOD_LABELS[m]),
                  selLog.energy && `Energy ${selLog.energy}/5`,
                  selLog.sleep && `Sleep ${selLog.sleep}/5`,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Notes only'}
                {selLog.notes && <p className="mt-2 whitespace-pre-wrap text-ink">{selLog.notes}</p>}
              </div>
            )}

            {sel > today ? (
              <p className="text-sm text-muted">This day is in the future – you can log it when it arrives.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {selPeriod ? (
                  <Button variant="soft" icon="edit" onClick={() => setEditor({ open: true, entry: selPeriod })}>
                    Edit this period
                  </Button>
                ) : (
                  <>
                    {ongoing && sel > ongoing.start && daysBetween(ongoing.start, sel) < 15 && (
                      <Button variant="soft" icon="check" onClick={() => void markEnd(sel)}>
                        Mark as last day of period
                      </Button>
                    )}
                    <Button variant="soft" icon="drop" onClick={() => setEditor({ open: true, defaultStart: sel })}>
                      Period started this day
                    </Button>
                  </>
                )}
                <Button variant="outline" icon="log" onClick={() => navigate({ name: 'log', date: sel })}>
                  {selLog ? 'Edit daily log' : 'Add daily log'}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <PeriodEditor
        open={editor.open}
        entry={editor.entry}
        defaultStart={editor.defaultStart}
        onClose={() => {
          setEditor({ open: false });
          setSelected(undefined);
        }}
      />
    </>
  );
}
