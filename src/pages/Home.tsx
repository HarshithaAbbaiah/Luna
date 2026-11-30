import { useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { BackupReminder } from '../components/BackupReminder';
import { CycleRing } from '../components/CycleRing';
import { Icon, type IconName } from '../components/Icon';
import { PeriodEditor } from '../components/PeriodEditor';
import { useToast } from '../components/Toast';
import { Button, Card, EstimateTag, Notice, cx } from '../components/ui';
import { PHASE_INFO, estimatedPeriodLength } from '../lib/cycle';
import { daysBetween, formatDate, formatLong } from '../lib/dates';
import { FLOW_LABELS, MOOD_ICON, MOOD_LABELS, SYMPTOM_LABELS } from '../lib/types';
import { ValidationError, useData } from '../state/DataContext';
import { href, navigate } from '../state/router';

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function StatCard({ icon, tone, label, value, detail, estimate, delay }: { icon: IconName; tone: 'rose' | 'lavender' | 'cream'; label: string; value: string; detail?: string; estimate?: boolean; delay: number }) {
  const tones = { rose: 'bg-rose-100 text-rose-600', lavender: 'bg-lavender-100 text-lavender-600', cream: 'bg-cream-deep text-ink-soft' };
  return (
    <article className="card animate-fade-up flex flex-col gap-3 p-4 sm:p-5" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between gap-2">
        <span className={cx('flex h-9 w-9 items-center justify-center rounded-full', tones[tone])}>
          <Icon name={icon} size={18} />
        </span>
        {estimate && <EstimateTag />}
      </div>
      <div>
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-0.5 font-display text-xl leading-snug font-semibold text-ink sm:text-2xl">{value}</p>
        {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
      </div>
    </article>
  );
}

export function Home() {
  const { today, status, predictions: p, stats, settings, logs, startPeriodToday, endOngoingPeriod, enterDemo, periods } = useData();
  const toast = useToast();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editEntryOpen, setEditEntryOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const info = PHASE_INFO[status.phase];
  const todayLog = logs.get(today);

  const run = async (fn: () => Promise<string | void | undefined>, ok: string) => {
    setBusy(true);
    try {
      const warning = await fn();
      toast(ok);
      if (typeof warning === 'string') toast(warning, 'info');
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Something went wrong. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const ringLabel =
    status.phase === 'menstrual' && status.periodDay
      ? `Period · day ${status.periodDay}`
      : status.phase === 'late'
        ? `${p.lateDays} ${p.lateDays === 1 ? 'day' : 'days'} late`
        : p.available && p.daysUntilNext !== undefined
          ? `${info.label}`
          : info.label;
  const ringSub =
    status.phase !== 'late' && p.available && p.daysUntilNext !== undefined
      ? p.daysUntilNext === 0
        ? 'Period expected today'
        : `${p.daysUntilNext} ${p.daysUntilNext === 1 ? 'day' : 'days'} until next period`
      : undefined;

  if (status.phase === 'none') {
    return (
      <>
        <PageHeader title={`${greeting()}.`} subtitle={formatLong(today)} />
        <Card className="animate-fade-up overflow-hidden !p-0">
          <div className="bg-gradient-to-br from-rose-100 via-cream to-lavender-100 px-6 py-10 text-center sm:px-10">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface text-rose-500 shadow-sm">
              <Icon name="moon" size={30} />
            </span>
            <h2 className="text-3xl font-semibold">Welcome to Luna</h2>
            <p className="mx-auto mt-2 max-w-md text-ink-soft">
              A calm, private space to understand your cycle. Start by logging when your last period began – Luna learns your rhythm from there.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="lg" icon="drop" onClick={() => setEditorOpen(true)}>
                Log my last period
              </Button>
              <Button size="lg" variant="outline" icon="sparkle" onClick={() => void enterDemo().catch(() => toast('Could not start demo mode.', 'error'))}>
                Explore with demo data
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 px-6 py-4 text-sm text-muted">
            <Icon name="shield" size={16} /> Everything stays on this device. No account, no tracking.
          </div>
        </Card>
        <PeriodEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
      </>
    );
  }

  const daysSinceLast = status.lastPeriodStart ? daysBetween(status.lastPeriodStart, today) : 0;

  return (
    <>
      <PageHeader title={`${greeting()}.`} subtitle={formatLong(today)} />
      <BackupReminder />
      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <Card className="animate-fade-up flex flex-col items-center gap-5 !p-6 sm:!p-8">
          <CycleRing
            cycleDay={status.cycleDay}
            cycleLength={stats.predictionLength}
            periodLength={status.ongoingPeriod ? status.periodDay : estimatedPeriodLength(stats, settings)}
            fertile={settings.showFertility && p.cycles[0]?.showFertility ? { start: p.cycles[0].fertileStart, end: p.cycles[0].fertileEnd } : undefined}
            cycleStart={status.lastPeriodStart}
            phase={status.phase}
            label={ringLabel}
            sublabel={ringSub}
          />
          <p className="max-w-sm text-center text-sm text-ink-soft">{info.description}</p>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
            {status.ongoingPeriod ? (
              <Button size="lg" icon="check" disabled={busy} onClick={() => void run(() => endOngoingPeriod(), 'Period end saved')}>
                My period ended today
              </Button>
            ) : (
              <Button size="lg" icon="drop" disabled={busy} onClick={() => void run(startPeriodToday, 'Period start logged – take care')}>
                Period started today
              </Button>
            )}
            <Button size="lg" variant="outline" icon="plus" onClick={() => setEditorOpen(true)}>
              Log another date
            </Button>
          </div>
          {status.ongoingPeriod && (status.periodDay ?? 0) > 1 && (
            <button type="button" className="text-sm font-medium text-rose-600 hover:underline" onClick={() => setEditEntryOpen(true)}>
              Ended earlier? Set the end date
            </button>
          )}
        </Card>

        <div className="flex flex-col gap-5">
          {!p.available && p.reason === 'need-more-data' && (
            <Notice>
              Luna needs one more period start to estimate your cycle. Never assuming a "standard" 28 days, it learns from you. You can also{' '}
              <a className="font-semibold underline" href={href({ name: 'settings' })}>
                enter your typical cycle length
              </a>{' '}
              for early estimates.
            </Notice>
          )}
          {!p.available && p.reason === 'stale' && (
            <Notice tone="warning">
              It's been {daysSinceLast} days since your last logged period. If you've had one since, log it to refresh your estimates.
            </Notice>
          )}
          {p.lateDays > 0 && (
            <Notice tone="warning">
              Your period is {p.lateDays} {p.lateDays === 1 ? 'day' : 'days'} later than estimated. Cycles vary naturally with stress, travel, illness and more.
            </Notice>
          )}

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <StatCard
              icon="drop"
              tone="rose"
              label="Next period"
              estimate
              delay={0}
              value={p.available && p.nextPeriod ? formatDate(p.nextPeriod, { day: 'numeric', month: 'short' }) : '—'}
              detail={
                p.available
                  ? p.lateDays > 0
                    ? 'Expected any day'
                    : p.nextPeriodEarliest && p.nextPeriodLatest
                      ? `Likely ${formatDate(p.nextPeriodEarliest)} – ${formatDate(p.nextPeriodLatest)}`
                      : `In ${p.daysUntilNext} ${p.daysUntilNext === 1 ? 'day' : 'days'}`
                  : 'Not enough data yet'
              }
            />
            <StatCard
              icon="calendar"
              tone="cream"
              label="Days remaining"
              delay={60}
              value={p.available ? (p.lateDays > 0 ? `${p.lateDays} late` : `${p.daysUntilNext} ${p.daysUntilNext === 1 ? 'day' : 'days'}`) : '—'}
              detail={p.available ? 'until your estimated period' : undefined}
            />
            {settings.showFertility && (
              <>
                <StatCard
                  icon="sparkle"
                  tone="lavender"
                  label="Ovulation"
                  estimate
                  delay={120}
                  value={p.ovulation ? formatDate(p.ovulation, { day: 'numeric', month: 'short' }) : '—'}
                  detail={p.ovulation ? (p.ovulation === today ? 'Estimated today' : formatDate(p.ovulation, { weekday: 'long' })) : 'Not enough data yet'}
                />
                <StatCard
                  icon="moon"
                  tone="lavender"
                  label="Fertile window"
                  estimate
                  delay={180}
                  value={p.fertileStart && p.fertileEnd ? `${formatDate(p.fertileStart)} – ${formatDate(p.fertileEnd, { day: 'numeric' })}` : '—'}
                  detail={
                    p.fertileStart && p.fertileStart <= today
                      ? 'Happening now'
                      : p.fertileStart
                        ? `Starts in ${daysBetween(today, p.fertileStart)} ${daysBetween(today, p.fertileStart) === 1 ? 'day' : 'days'}`
                        : undefined
                  }
                />
              </>
            )}
            <StatCard
              icon="insights"
              tone="cream"
              label="Average cycle"
              delay={240}
              value={stats.averageCycleLength ? `${stats.averageCycleLength} days` : stats.predictionSource === 'settings' ? `~${stats.predictionLength} days` : '—'}
              detail={
                stats.validCycleCount
                  ? `From ${stats.validCycleCount} recorded ${stats.validCycleCount === 1 ? 'cycle' : 'cycles'}`
                  : stats.predictionSource === 'settings'
                    ? 'From your settings'
                    : 'Needs 2 period starts'
              }
            />
            <StatCard
              icon="drop"
              tone="rose"
              label="Average period"
              delay={300}
              value={stats.averagePeriodLength ? `${stats.averagePeriodLength} days` : '—'}
              detail={`${periods.length} ${periods.length === 1 ? 'period' : 'periods'} logged`}
            />
          </div>

          <Card className="animate-fade-up">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-eyebrow">Today</p>
                <h2 className="mt-1 text-lg font-semibold">{todayLog ? 'Your log for today' : 'How are you feeling?'}</h2>
              </div>
              <Button variant={todayLog ? 'outline' : 'soft'} size="sm" icon={todayLog ? 'edit' : 'plus'} onClick={() => navigate({ name: 'log', date: today })}>
                {todayLog ? 'Edit' : 'Add log'}
              </Button>
            </div>
            {todayLog ? (
              <div className="mt-3 flex flex-wrap gap-1.5 text-sm">
                {todayLog.flow && <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">{FLOW_LABELS[todayLog.flow]} flow</span>}
                {todayLog.moods.map((m) => (
                  <span key={m} className="inline-flex items-center gap-1.5 rounded-full bg-lavender-100 px-3 py-1 text-lavender-600">
                    <Icon name={MOOD_ICON[m]} size={16} /> {MOOD_LABELS[m]}
                  </span>
                ))}
                {todayLog.symptoms.map((s) => (
                  <span key={s} className="rounded-full bg-cream-deep px-3 py-1 text-ink-soft">
                    {SYMPTOM_LABELS[s]}
                  </span>
                ))}
                {todayLog.energy && <span className="rounded-full bg-cream-deep px-3 py-1 text-ink-soft">Energy {todayLog.energy}/5</span>}
                {todayLog.sleep && <span className="rounded-full bg-cream-deep px-3 py-1 text-ink-soft">Sleep {todayLog.sleep}/5</span>}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">Logging symptoms and mood helps you spot patterns over time.</p>
            )}
          </Card>
        </div>
      </div>
      <p className="mt-6 text-center text-xs text-muted">
        Estimates are based on your logged history and natural cycles vary. Luna is not a medical device and must not be used as contraception.
      </p>
      <PeriodEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
      <PeriodEditor open={editEntryOpen} entry={status.ongoingPeriod} onClose={() => setEditEntryOpen(false)} />
    </>
  );
}
