/**
 * Floating calendar dates (change task-scheduling): a task date is a day (`YYYY-MM-DD`) with an optional
 * time (`HH:MM`), with no time zone. "Today" is decided by the device that shows the task.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** True for a real calendar day in `YYYY-MM-DD` (rejects 2026-02-30). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** True for `HH:MM` between 00:00 and 23:59. */
export const isIsoTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME_RE.test(value);

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of `date` as `YYYY-MM-DD`. */
export function localIsoDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `YYYY-MM-DD` plus `days` (may be negative). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** Day of week of `YYYY-MM-DD`: 0 = Sunday … 6 = Saturday. */
export function weekday(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export type DueBucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';
export const DUE_BUCKETS: readonly DueBucket[] = [
  'overdue',
  'today',
  'tomorrow',
  'week',
  'later',
  'none',
];

/** Where a due date falls relative to `today`: `week` is days 2–7 ahead. */
export function dueBucket(dueDate: string | null, today: string): DueBucket {
  if (!dueDate) return 'none';
  const diff = daysBetween(today, dueDate);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff <= 7) return 'week';
  return 'later';
}

/** Task priority: 0 none, 1 urgent … 4 low. */
export type Priority = 0 | 1 | 2 | 3 | 4;
export const PRIORITIES: readonly Priority[] = [1, 2, 3, 4, 0];
export const isPriority = (value: unknown): value is Priority =>
  value === 0 || value === 1 || value === 2 || value === 3 || value === 4;

/**
 * Short label of a floating date: «Today», «Tomorrow», the weekday within the next week, otherwise the
 * date (with the year only when it is not this year); the time appended when there is one, as
 * `HH:MM` or as `words.time` formats it (e.g. the phone's 12/24 h clock).
 */
export function formatDue(
  dueDate: string,
  dueTime: string | null,
  today: string,
  language: string,
  words: { today: string; tomorrow: string; time?: (hhmm: string) => string },
): string {
  const bucket = dueBucket(dueDate, today);
  const [y, m, d] = dueDate.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  const day =
    bucket === 'today'
      ? words.today
      : bucket === 'tomorrow'
        ? words.tomorrow
        : bucket === 'week'
          ? new Intl.DateTimeFormat(language, { weekday: 'long' }).format(date)
          : new Intl.DateTimeFormat(language, {
              day: 'numeric',
              month: 'short',
              ...(y === Number(today.slice(0, 4)) ? {} : { year: 'numeric' as const }),
            }).format(date);
  return dueTime ? `${day} ${words.time ? words.time(dueTime) : dueTime}` : day;
}
