import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  dueBucket,
  formatDue,
  isIsoDate,
  isIsoTime,
  isPriority,
  localIsoDate,
  weekday,
} from '../src/dates.js';

describe('floating dates', () => {
  it('validates real days and times', () => {
    expect(isIsoDate('2026-12-31')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-1-01')).toBe(false);
    expect(isIsoDate(20261231)).toBe(false);
    expect(isIsoTime('00:00')).toBe(true);
    expect(isIsoTime('23:59')).toBe(true);
    expect(isIsoTime('24:00')).toBe(false);
    expect(isIsoTime('9:00')).toBe(false);
  });

  it('does day arithmetic across months, years and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-11-02', '2026-11-01')).toBe(-1);
    expect(weekday('2026-12-12')).toBe(6);
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('puts due dates in buckets relative to today', () => {
    const today = '2026-12-12';
    expect(dueBucket(null, today)).toBe('none');
    expect(dueBucket('2026-12-11', today)).toBe('overdue');
    expect(dueBucket('2026-12-12', today)).toBe('today');
    expect(dueBucket('2026-12-13', today)).toBe('tomorrow');
    expect(dueBucket('2026-12-19', today)).toBe('week');
    expect(dueBucket('2026-12-20', today)).toBe('later');
  });

  it('accepts priorities 0 to 4 only', () => {
    expect([0, 1, 4].every(isPriority)).toBe(true);
    expect([5, -1, 1.5, '1'].some(isPriority)).toBe(false);
  });
});

describe('formatDue', () => {
  const words = { today: 'Hoy', tomorrow: 'Mañana' };
  it('uses words, weekdays and dates', () => {
    expect(formatDue('2026-12-12', '09:30', '2026-12-12', 'es', words)).toBe('Hoy 09:30');
    // The caller may show the time in the device's clock (12 h).
    expect(
      formatDue('2026-12-12', '21:30', '2026-12-12', 'es', { ...words, time: () => '9:30 p. m.' }),
    ).toBe('Hoy 9:30 p. m.');
    expect(formatDue('2026-12-13', null, '2026-12-12', 'es', words)).toBe('Mañana');
    expect(formatDue('2026-12-15', null, '2026-12-12', 'es', words)).toBe('martes');
    expect(formatDue('2026-12-25', null, '2026-12-12', 'es', words)).toMatch(/25/);
    expect(formatDue('2027-01-25', null, '2026-12-12', 'es', words)).toMatch(/2027/);
    expect(formatDue('2026-12-01', null, '2026-12-12', 'es', words)).not.toMatch(/2026/);
  });
});
