import { describe, expect, it } from 'vitest';
import { csvField, logsToCSV, periodsToCSV } from './exportData';

describe('CSV export', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line1\nline2')).toBe('"line1\nline2"');
  });
  it('neutralises spreadsheet formula injection', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('+1')).toBe("'+1");
  });
  it('exports periods sorted with lengths', () => {
    const csv = periodsToCSV([
      { id: 'b', start: '2026-02-01' },
      { id: 'a', start: '2026-01-01', end: '2026-01-05' },
    ]);
    expect(csv.split('\r\n')).toEqual(['start_date,end_date,length_days', '2026-01-01,2026-01-05,5', '2026-02-01,,']);
  });
  it('exports logs with readable labels', () => {
    const csv = logsToCSV([{ date: '2026-01-02', flow: 'heavy', symptoms: ['cramps', 'backPain'], moods: ['calm'], energy: 2, notes: 'ok', updatedAt: 0 }]);
    expect(csv.split('\r\n')[1]).toBe('2026-01-02,Heavy,Cramps; Back pain,Calm,2,,ok');
  });
});
