import { describe, expect, it } from 'vitest';
import {
  isoWeekday,
  maskToWeekdays,
  nextOccurrence,
  parseRecurrence,
  weekdaysToMask,
  type Recurrence,
} from '../src/index.js';

const rule = (unit: Recurrence['unit'], interval = 1, weekdays: number[] = []): Recurrence => ({
  unit,
  interval,
  weekdays,
});

describe('recurrence', () => {
  it('validates rules', () => {
    expect(parseRecurrence(null)).toEqual({ value: null });
    expect(parseRecurrence({ unit: 'week', weekdays: [5, 1] })).toEqual({
      value: { unit: 'week', interval: 1, weekdays: [1, 5] },
    });
    for (const bad of [
      'daily',
      [],
      { unit: 'hour' },
      { unit: 'day', interval: 0 },
      { unit: 'day', interval: 1.5 },
      { unit: 'day', interval: 400 },
      { unit: 'week', weekdays: [0] },
      { unit: 'week', weekdays: [1, 1] },
      { unit: 'month', weekdays: [1] },
    ]) {
      expect(parseRecurrence(bad)).toHaveProperty('problem');
    }
  });

  it('weekday helpers', () => {
    expect(isoWeekday('2026-12-14')).toBe(1); // Monday
    expect(isoWeekday('2026-12-13')).toBe(7); // Sunday
    expect(maskToWeekdays(weekdaysToMask([1, 3, 7]))).toEqual([1, 3, 7]);
  });

  it('days, months and years', () => {
    expect(nextOccurrence(rule('day'), '2026-12-31')).toBe('2027-01-01');
    expect(nextOccurrence(rule('day', 3), '2026-12-12')).toBe('2026-12-15');
    expect(nextOccurrence(rule('month'), '2026-01-31')).toBe('2026-02-28');
    expect(nextOccurrence(rule('month', 2), '2026-11-15')).toBe('2027-01-15');
    expect(nextOccurrence(rule('year'), '2028-02-29')).toBe('2029-02-28');
  });

  it('weeks, with and without weekdays', () => {
    expect(nextOccurrence(rule('week'), '2026-12-12')).toBe('2026-12-19');
    expect(nextOccurrence(rule('week', 2), '2026-12-12')).toBe('2026-12-26');
    // Monday, Wednesday, Friday from Wednesday 16th → Friday 18th → Monday 21st.
    const mwf = rule('week', 1, [1, 3, 5]);
    expect(nextOccurrence(mwf, '2026-12-16')).toBe('2026-12-18');
    expect(nextOccurrence(mwf, '2026-12-18')).toBe('2026-12-21');
    // Every two weeks on Monday and Friday, from Friday 18th → Monday 28th (skips a week).
    expect(nextOccurrence(rule('week', 2, [1, 5]), '2026-12-18')).toBe('2026-12-28');
    expect(nextOccurrence(rule('week', 2, [1, 5]), '2026-12-14')).toBe('2026-12-18');
  });
});
