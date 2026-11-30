import { daysBetween, type ISODate } from '../lib/dates';
import { Icon } from './Icon';
import type { Phase } from '../lib/cycle';

/**
 * Circular cycle overview: the ring is the cycle (estimated length), with arcs for
 * the period, the estimated fertile window, and a marker for today.
 */
export function CycleRing({
  cycleDay,
  cycleLength,
  periodLength,
  fertile,
  cycleStart,
  phase,
  label,
  sublabel,
}: {
  cycleDay?: number;
  cycleLength?: number;
  periodLength?: number;
  fertile?: { start: ISODate; end: ISODate };
  cycleStart?: ISODate;
  phase: Phase;
  label: string;
  sublabel?: string;
}) {
  const size = 260;
  const r = 108;
  const c = 2 * Math.PI * r;
  const total = cycleLength && cycleDay ? Math.max(cycleLength, cycleDay) : undefined;

  const arc = (fromDay: number, toDay: number) => {
    if (!total) return null;
    const a = Math.max(0, (fromDay - 1) / total);
    const b = Math.min(1, toDay / total);
    if (b <= a) return null;
    return { dash: `${(b - a) * c - 3} ${c}`, offset: -a * c };
  };

  const periodArc = periodLength ? arc(1, periodLength) : null;
  const fertileArc =
    fertile && cycleStart ? arc(daysBetween(cycleStart, fertile.start) + 1, daysBetween(cycleStart, fertile.end) + 1) : null;
  const angle = total && cycleDay ? ((cycleDay - 0.5) / total) * 2 * Math.PI : 0;
  const dot = { x: size / 2 + r * Math.sin(angle), y: size / 2 - r * Math.cos(angle) };

  const glow: Record<Phase, string> = {
    menstrual: 'from-rose-200/80 to-rose-50',
    follicular: 'from-rose-100 to-cream',
    fertile: 'from-lavender-200/80 to-lavender-50',
    ovulation: 'from-lavender-200 to-lavender-50',
    luteal: 'from-[#f1e3d6] to-cream',
    late: 'from-rose-100 to-cream',
    unknown: 'from-cream-deep to-cream',
    none: 'from-cream-deep to-cream',
  };

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[260px]">
      <div className={`absolute inset-6 rounded-full bg-gradient-to-b ${glow[phase]} transition-colors duration-700`} />
      <svg viewBox={`0 0 ${size} ${size}`} className="relative h-full w-full" role="img" aria-label={`${label}${sublabel ? `, ${sublabel}` : ''}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth="10" />
          {fertileArc && (
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-lavender-300)" strokeWidth="10" strokeLinecap="round" strokeDasharray={fertileArc.dash} strokeDashoffset={fertileArc.offset} />
          )}
          {periodArc && (
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-rose-400)" strokeWidth="10" strokeLinecap="round" strokeDasharray={periodArc.dash} strokeDashoffset={periodArc.offset} />
          )}
        </g>
        {total && cycleDay && (
          <g>
            <circle cx={dot.x} cy={dot.y} r="11" fill="var(--color-surface)" />
            <circle cx={dot.x} cy={dot.y} r="7" fill="var(--color-ink)" />
          </g>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {cycleDay ? (
          <>
            <span className="label-eyebrow">Cycle day</span>
            <span className="font-display text-7xl leading-none font-semibold text-ink">{cycleDay}</span>
          </>
        ) : (
          <Icon name="moon" size={44} className="text-rose-400" />
        )}
        <span className="mt-2 max-w-[160px] text-[15px] font-medium text-ink-soft">{label}</span>
        {sublabel && <span className="mt-0.5 text-xs text-muted">{sublabel}</span>}
      </div>
    </div>
  );
}
