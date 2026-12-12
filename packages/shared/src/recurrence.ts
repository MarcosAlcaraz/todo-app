import { addDays, weekday } from './dates.js';

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';
export const RECURRENCE_UNITS: readonly RecurrenceUnit[] = ['day', 'week', 'month', 'year'];
export const MAX_RECURRENCE_INTERVAL = 365;

/**
 * How a task repeats, counted from its due date: every `interval` days/weeks/months/years. Weekly
 * rules may name ISO weekdays (1 = Monday … 7 = Sunday); empty means «the due date's weekday».
 */
export interface Recurrence {
  unit: RecurrenceUnit;
  interval: number;
  weekdays: number[];
}

/** Validates a recurrence from the API; `null` clears it. */
export function parseRecurrence(raw: unknown): { value: Recurrence | null } | { problem: string } {
  if (raw === null) return { value: null };
  if (typeof raw !== 'object' || Array.isArray(raw))
    return { problem: 'recurrence must be an object or null' };
  const { unit, interval = 1, weekdays = [] } = raw as Record<string, unknown>;
  if (!RECURRENCE_UNITS.includes(unit as RecurrenceUnit)) {
    return { problem: `recurrence.unit must be one of ${RECURRENCE_UNITS.join(', ')}` };
  }
  if (
    !Number.isInteger(interval) ||
    (interval as number) < 1 ||
    (interval as number) > MAX_RECURRENCE_INTERVAL
  ) {
    return { problem: `recurrence.interval must be 1-${MAX_RECURRENCE_INTERVAL}` };
  }
  if (
    !Array.isArray(weekdays) ||
    !weekdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) ||
    new Set(weekdays).size !== weekdays.length
  ) {
    return { problem: 'recurrence.weekdays must be distinct ISO weekdays (1-7)' };
  }
  if (unit !== 'week' && weekdays.length > 0)
    return { problem: 'weekdays only apply to weekly rules' };
  return {
    value: {
      unit: unit as RecurrenceUnit,
      interval: interval as number,
      weekdays: [...(weekdays as number[])].sort((a, b) => a - b),
    },
  };
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a date. */
export const isoWeekday = (date: string) => ((weekday(date) + 6) % 7) + 1;

/** Bit mask of ISO weekdays for storage (Monday = bit 0). */
export const weekdaysToMask = (days: readonly number[]) =>
  days.reduce((m, d) => m | (1 << (d - 1)), 0);
export const maskToWeekdays = (mask: number) =>
  [1, 2, 3, 4, 5, 6, 7].filter((d) => (mask & (1 << (d - 1))) !== 0);

const pad = (n: number) => String(n).padStart(2, '0');

function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  // Clamp to the month's last day (31 Jan + 1 month = 28/29 Feb).
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

/** The next due date after `from` (a due date) under `rule`. */
export function nextOccurrence(rule: Recurrence, from: string): string {
  switch (rule.unit) {
    case 'day':
      return addDays(from, rule.interval);
    case 'month':
      return addMonths(from, rule.interval);
    case 'year':
      return addMonths(from, rule.interval * 12);
    case 'week': {
      if (rule.weekdays.length === 0) return addDays(from, 7 * rule.interval);
      // Weeks start on Monday; only every `interval`-th week counts, starting with `from`'s week.
      const monday = addDays(from, 1 - isoWeekday(from));
      for (let i = 1; i <= 7 * rule.interval + 7; i++) {
        const candidate = addDays(from, i);
        const week = Math.floor((Date.parse(candidate) - Date.parse(monday)) / (7 * 86_400_000));
        if (week % rule.interval === 0 && rule.weekdays.includes(isoWeekday(candidate))) {
          return candidate;
        }
      }
      return addDays(from, 7 * rule.interval);
    }
  }
}

/** Short weekday names (Monday first) in `language`. */
export function weekdayNames(language: string, style: 'short' | 'narrow' = 'short'): string[] {
  // 14 Dec 2026 is a Monday.
  return [0, 1, 2, 3, 4, 5, 6].map((i) =>
    new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' }).format(
      new Date(Date.UTC(2026, 11, 14 + i)),
    ),
  );
}
