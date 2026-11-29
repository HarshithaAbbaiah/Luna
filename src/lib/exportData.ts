import { periodLength, sortPeriods } from './cycle';
import { FLOW_LABELS, MOOD_LABELS, SYMPTOM_LABELS, type DailyLog, type PeriodEntry } from './types';

/** Quote a CSV field when needed, and neutralise spreadsheet formula injection. */
export function csvField(value: unknown): string {
  let s = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const row = (cells: unknown[]) => cells.map(csvField).join(',');

export function periodsToCSV(periods: PeriodEntry[]): string {
  const lines = [row(['start_date', 'end_date', 'length_days'])];
  for (const p of sortPeriods(periods)) lines.push(row([p.start, p.end ?? '', periodLength(p) ?? '']));
  return lines.join('\r\n');
}

export function logsToCSV(logs: DailyLog[]): string {
  const lines = [row(['date', 'flow', 'symptoms', 'moods', 'energy_1_5', 'sleep_1_5', 'notes'])];
  for (const l of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    lines.push(
      row([
        l.date,
        l.flow ? FLOW_LABELS[l.flow] : '',
        l.symptoms.map((s) => SYMPTOM_LABELS[s]).join('; '),
        l.moods.map((m) => MOOD_LABELS[m]).join('; '),
        l.energy ?? '',
        l.sleep ?? '',
        l.notes,
      ]),
    );
  }
  return lines.join('\r\n');
}

export function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
