import { useMemo, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../components/AppShell';
import { Button, Card, EmptyState, EstimateTag, Segmented, SectionTitle, cx } from '../components/ui';
import { MAX_CYCLE_LENGTH, MIN_CYCLE_LENGTH, type Regularity } from '../lib/cycle';
import { formatDate, formatMonthYear } from '../lib/dates';
import { monthlyStats, moodFrequency, recentLogs, symptomFrequency } from '../lib/insights';
import { MOOD_ICON, MOOD_LABELS, SYMPTOM_LABELS } from '../lib/types';
import { Icon } from '../components/Icon';
import { useData } from '../state/DataContext';
import { navigate } from '../state/router';

// Chart colours (validated against white): accent rose for periods, indigo for cycle/mood data.
const ROSE = '#c2185b';
const LAVENDER = '#5b5fc7';
const EXCLUDED = '#d6d3d4';
const GRID = '#eeeced';
const AXIS_LINE = '#e6e3e4';
const LABEL = '#4a4346';
const AXIS = { fontSize: 12, fill: '#6f686b' };

const REGULARITY: Record<Regularity, { label: string; text: string; tone: string }> = {
  regular: { label: 'Regular', text: 'Your cycle lengths vary by 7 days or less.', tone: 'bg-sage-100 text-sage-600' },
  'somewhat-irregular': { label: 'Somewhat irregular', text: 'Your cycle lengths vary by 8–20 days.', tone: 'bg-amber-100 text-amber-700' },
  irregular: { label: 'Irregular', text: 'Your cycle lengths vary by more than 20 days. Consider mentioning this to a doctor.', tone: 'bg-rose-100 text-rose-700' },
  insufficient: { label: 'Not enough data', text: 'Log at least 4 period starts (3 full cycles) to assess regularity.', tone: 'bg-cream-deep text-ink-soft' },
};

function Tile({ label, value, detail, children }: { label: string; value: ReactNode; detail?: ReactNode; children?: ReactNode }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl tracking-tight font-semibold text-ink sm:text-3xl">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
      {children}
    </div>
  );
}

interface TooltipProps {
  active?: boolean;
  payload?: { payload: Record<string, unknown> }[];
  render: (row: Record<string, unknown>) => ReactNode;
}
function ChartTooltip({ active, payload, render }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink shadow-[var(--shadow-lift)]">{render(payload[0].payload)}</div>;
}

type Range = '6' | '12' | 'all';

export function Insights() {
  const { periods, logs, stats, today, predictions } = useData();
  const [range, setRange] = useState<Range>('12');
  const allLogs = useMemo(() => [...logs.values()], [logs]);

  const cycleRows = useMemo(() => {
    const rows = stats.cycles.map((c) => ({
      key: c.start,
      label: formatDate(c.start, { month: 'short', day: 'numeric' }),
      full: `${formatDate(c.start, { day: 'numeric', month: 'short', year: 'numeric' })} – ${formatDate(c.nextStart, { day: 'numeric', month: 'short' })}`,
      length: c.length,
      period: c.periodLength,
      included: c.included,
    }));
    return range === 'all' ? rows : rows.slice(-Number(range));
  }, [stats.cycles, range]);
  const periodRows = cycleRows.filter((r) => r.period);

  const months = useMemo(() => monthlyStats(periods, allLogs, today, 6), [periods, allLogs, today]);
  const last90 = useMemo(() => recentLogs(allLogs, today, 90), [allLogs, today]);
  const symptoms = useMemo(() => symptomFrequency(last90).map((s) => ({ name: SYMPTOM_LABELS[s.symptom], count: s.count })), [last90]);
  const moods = useMemo(() => moodFrequency(last90).map((m) => ({ name: MOOD_LABELS[m.mood], count: m.count })), [last90]);
  const reg = REGULARITY[stats.regularity];

  if (periods.length === 0) {
    return (
      <>
        <PageHeader title="Insights" />
        <Card>
          <EmptyState icon="insights" title="Insights appear as you log" action={<Button onClick={() => navigate({ name: 'calendar' })}>Log a period</Button>}>
            Once you've logged a couple of periods, Luna shows your averages, regularity and trends – all calculated on this device from your real data.
          </EmptyState>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Insights" subtitle="Calculated from your recorded data only." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile
          label="Average cycle"
          value={stats.averageCycleLength ? `${stats.averageCycleLength} d` : '—'}
          detail={stats.shortestCycle ? `Range ${stats.shortestCycle}–${stats.longestCycle} days` : 'Needs 2 period starts'}
        />
        <Tile label="Average period" value={stats.averagePeriodLength ? `${stats.averagePeriodLength} d` : '—'} detail={stats.averagePeriodLength ? 'From periods with an end date' : 'Add end dates to see this'} />
        <Tile label="Cycles tracked" value={stats.validCycleCount} detail={`${periods.length} periods logged`} />
        <Tile label="Regularity" value={<span className="text-xl sm:text-2xl">{reg.label}</span>}>
          <span className={cx('mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold', reg.tone)}>
            {stats.regularityRange !== undefined ? `${stats.regularityRange}-day spread` : 'Keep logging'}
          </span>
        </Tile>
      </div>
      <p className="mt-3 text-sm text-ink-soft">{reg.text}</p>

      {predictions.available && predictions.nextPeriod && (
        <Card className="mt-5 flex flex-wrap items-center justify-between gap-3 !py-4">
          <p className="text-sm text-ink-soft">
            Next period estimated around <strong className="text-ink">{formatDate(predictions.nextPeriod, { weekday: 'short', day: 'numeric', month: 'long' })}</strong>
            {stats.predictionSource === 'settings' ? ', based on the typical cycle length in your settings.' : `, based on your last ${Math.min(stats.validCycleCount, 6)} cycles.`}
          </p>
          <EstimateTag>Estimate · {stats.confidence} confidence</EstimateTag>
        </Card>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <SectionTitle
            action={
              <Segmented<Range>
                label="Cycles shown"
                value={range}
                onChange={setRange}
                options={[
                  { value: '6', label: '6' },
                  { value: '12', label: '12' },
                  { value: 'all', label: 'All' },
                ]}
              />
            }
          >
            Cycle length
          </SectionTitle>
          {cycleRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Log your next period start to see your first full cycle.</p>
          ) : (
            <>
              <div className="h-64" role="img" aria-label="Bar chart of cycle lengths in days">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cycleRows} margin={{ top: 20, right: 8, left: -20, bottom: 0 }} barCategoryGap="28%">
                    <CartesianGrid vertical={false} stroke={GRID} />
                    <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: AXIS_LINE }} interval="preserveStartEnd" />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, (max: number) => Math.max(35, max + 3)]} />
                    <Tooltip
                      cursor={{ fill: 'rgba(31,26,28,0.04)' }}
                      content={
                        <ChartTooltip
                          render={(r) => (
                            <>
                              <p className="font-semibold">{String(r.full)}</p>
                              <p>{String(r.length)}-day cycle</p>
                              {!r.included && <p className="text-muted">Excluded from averages (outside {MIN_CYCLE_LENGTH}–{MAX_CYCLE_LENGTH} days)</p>}
                            </>
                          )}
                        />
                      }
                    />
                    {stats.averageCycleLength && (
                      <ReferenceLine
                        y={stats.averageCycleLength}
                        stroke={LABEL}
                        strokeDasharray="4 4"
                        label={{ value: `avg ${stats.averageCycleLength}`, position: 'insideTopRight', fill: LABEL, fontSize: 11 }}
                      />
                    )}
                    <Bar dataKey="length" radius={[4, 4, 0, 0]} maxBarSize={36}>
                      {cycleRows.map((r) => (
                        <Cell key={r.key} fill={r.included ? LAVENDER : EXCLUDED} />
                      ))}
                      {cycleRows.length <= 8 && <LabelList dataKey="length" position="top" style={{ fontSize: 11, fill: LABEL }} />}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {cycleRows.some((r) => !r.included) && <p className="mt-2 text-xs text-muted">Light grey bars are unusually short/long cycles (often a missed log) and are left out of averages.</p>}
            </>
          )}
        </Card>

        <Card>
          <SectionTitle>Period duration</SectionTitle>
          {periodRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Add end dates to your periods to see durations.</p>
          ) : (
            <div className="h-56" role="img" aria-label="Bar chart of period durations in days">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={periodRows} margin={{ top: 20, right: 8, left: -20, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: AXIS_LINE }} interval="preserveStartEnd" />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, (max: number) => Math.max(7, max + 1)]} />
                  <Tooltip
                    cursor={{ fill: 'rgba(31,26,28,0.04)' }}
                    content={<ChartTooltip render={(r) => <p><span className="font-semibold">{String(r.label)}</span> · {String(r.period)} days</p>} />}
                  />
                  <Bar dataKey="period" fill={ROSE} radius={[4, 4, 0, 0]} maxBarSize={32}>
                    {periodRows.length <= 8 && <LabelList dataKey="period" position="top" style={{ fontSize: 11, fill: LABEL }} />}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>Common symptoms</SectionTitle>
          <p className="-mt-2 mb-3 text-xs text-muted">Days logged in the last 90 days</p>
          {symptoms.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No symptoms logged in the last 90 days.</p>
          ) : (
            <HorizontalBars data={symptoms} color={ROSE} label="Symptom frequency" />
          )}
        </Card>

        <Card>
          <SectionTitle>Mood</SectionTitle>
          <p className="-mt-2 mb-3 text-xs text-muted">Days logged in the last 90 days</p>
          {moods.length === 0 ? <p className="py-8 text-center text-sm text-muted">No moods logged in the last 90 days.</p> : <HorizontalBars data={moods} color={LAVENDER} label="Mood frequency" />}
        </Card>

        <Card>
          <SectionTitle>Cycle history</SectionTitle>
          {stats.cycles.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Your completed cycles will be listed here.</p>
          ) : (
            <div className="-mx-1 max-h-80 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                  <tr>
                    <th className="px-1 py-2 font-medium">Started</th>
                    <th className="px-1 py-2 text-right font-medium">Cycle</th>
                    <th className="px-1 py-2 text-right font-medium">Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {[...stats.cycles].reverse().map((c) => (
                    <tr key={c.start} className={cx(!c.included && 'text-muted')}>
                      <td className="px-1 py-2">{formatDate(c.start, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      <td className="px-1 py-2 text-right tabular-nums">
                        {c.length} d{!c.included && <span className="ml-1 text-[10px]">(excl.)</span>}
                      </td>
                      <td className="px-1 py-2 text-right tabular-nums">{c.periodLength ? `${c.periodLength} d` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5">
        <SectionTitle>Monthly statistics</SectionTitle>
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-1 py-2 font-medium">Month</th>
                <th className="px-1 py-2 text-right font-medium">Period days</th>
                <th className="px-1 py-2 text-right font-medium">Days logged</th>
                <th className="px-1 py-2 text-right font-medium">Avg energy</th>
                <th className="px-1 py-2 text-right font-medium">Avg sleep</th>
                <th className="py-2 pr-1 pl-6 font-medium">Top symptom</th>
                <th className="px-1 py-2 font-medium">Top mood</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {[...months].reverse().map((m) => (
                <tr key={m.key}>
                  <td className="px-1 py-2.5 font-medium">{formatMonthYear(m.year, m.month0)}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{m.periodDays || '—'}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{m.daysLogged || '—'}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{m.avgEnergy ? `${m.avgEnergy}/5` : '—'}</td>
                  <td className="px-1 py-2.5 text-right tabular-nums">{m.avgSleep ? `${m.avgSleep}/5` : '—'}</td>
                  <td className="py-2.5 pr-1 pl-6">{m.topSymptom ? SYMPTOM_LABELS[m.topSymptom] : '—'}</td>
                  <td className="px-1 py-2.5">
                    {m.topMood ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name={MOOD_ICON[m.topMood]} size={16} className="text-lavender-600" /> {MOOD_LABELS[m.topMood]}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-6 text-center text-xs text-muted">Insights are for personal awareness only and are not medical advice.</p>
    </>
  );
}

function HorizontalBars({ data, color, label }: { data: { name: string; count: number }[]; color: string; label: string }) {
  return (
    <div style={{ height: Math.max(120, data.length * 40) }} role="img" aria-label={`${label}: ${data.map((d) => `${d.name} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, left: 0, bottom: 0 }} barCategoryGap="30%">
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={130} tick={{ ...AXIS, fill: LABEL }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: 'rgba(31,26,28,0.04)' }} content={<ChartTooltip render={(r) => <p><span className="font-semibold">{String(r.name)}</span> · {String(r.count)} days</p>} />} />
          <Bar dataKey="count" fill={color} radius={[0, 4, 4, 0]} maxBarSize={20}>
            <LabelList dataKey="count" position="right" style={{ fontSize: 11, fill: LABEL }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
