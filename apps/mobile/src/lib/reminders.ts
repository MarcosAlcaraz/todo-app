import type { ListDto, SetReminderRequest, TaskDto } from '@todo/shared';
import type { TodoApi } from './todo-api';

/** Identifier prefix of the notifications this app schedules (one per task). */
export const REMINDER_PREFIX = 'reminder:';
/** Android caps alarms per app (~500); only the nearest ones are scheduled. */
export const MAX_SCHEDULED = 64;

export interface DesiredReminder {
  id: string;
  taskId: string;
  title: string;
  listName: string;
  /** Epoch ms. */
  at: number;
}

export interface ScheduledReminder {
  id: string;
  at: number | null;
}

/** Pending reminders of open tasks still in the future, nearest first, capped. */
export function desiredReminders(
  entries: readonly { list: ListDto; tasks: readonly TaskDto[] }[],
  now: number,
): DesiredReminder[] {
  const out: DesiredReminder[] = [];
  for (const { list, tasks } of entries) {
    for (const task of tasks) {
      const reminder = task.reminder;
      if (!reminder || reminder.status !== 'pending' || task.completed) continue;
      const at = Date.parse(reminder.remindAt);
      if (Number.isNaN(at) || at <= now) continue;
      out.push({
        id: `${REMINDER_PREFIX}${task.id}`,
        taskId: task.id,
        title: task.title,
        listName: list.name,
        at,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX_SCHEDULED);
}

/**
 * What to change so the phone matches the server: cancel what is gone or moved, schedule what is
 * new or moved. Title changes reschedule too (the notification text would be stale).
 */
export function planSync(
  scheduled: readonly (ScheduledReminder & { title?: string })[],
  desired: readonly DesiredReminder[],
) {
  const wanted = new Map(desired.map((d) => [d.id, d]));
  const have = new Map(scheduled.map((s) => [s.id, s]));
  const same = (s: ScheduledReminder & { title?: string }, d: DesiredReminder) =>
    s.at === d.at && (s.title === undefined || s.title === d.title);
  const cancel = scheduled
    .filter((s) => {
      const d = wanted.get(s.id);
      return !d || !same(s, d);
    })
    .map((s) => s.id);
  const schedule = desired.filter((d) => {
    const s = have.get(d.id);
    return !s || !same(s, d);
  });
  return { cancel, schedule };
}

/** Every list with its tasks, a few lists at a time. */
export async function fetchEverything(todo: Pick<TodoApi, 'lists' | 'tasks'>, concurrency = 4) {
  const lists = await todo.lists.all();
  const out: { list: ListDto; tasks: TaskDto[] }[] = [];
  for (let i = 0; i < lists.length; i += concurrency) {
    const batch = lists.slice(i, i + concurrency);
    const tasks = await Promise.all(batch.map((list) => todo.tasks.of(list.id)));
    batch.forEach((list, j) => out.push({ list, tasks: tasks[j] ?? [] }));
  }
  return out;
}

/** Joins a picked day and a picked time (both local) into one instant. */
export function combineDayAndTime(day: Date, time: Date): Date {
  const result = new Date(day);
  result.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return result;
}

/** Body of `PUT /tasks/:id/reminder`; `timeZone` is the phone's IANA zone. */
export function reminderRequest(at: Date, timeZone: string): SetReminderRequest {
  return { remindAt: at.toISOString(), timeZone };
}

/** The phone's IANA zone, or UTC if the runtime cannot tell. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Short local date and time, e.g. «12 dic, 09:00». */
export function formatReminder(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Tasks for today on the icon badge: pending, due today or earlier, already started and not
 * «someday», in active lists (same rule as the Today view).
 */
export function todayCount(
  everything: { list: ListDto; tasks: TaskDto[] }[],
  today: string,
): number {
  let count = 0;
  for (const { list, tasks } of everything) {
    if (list.archived) continue;
    for (const task of tasks) {
      if (
        !task.completed &&
        !task.someday &&
        task.dueDate !== null &&
        task.dueDate <= today &&
        (task.startDate === null || task.startDate <= today)
      ) {
        count++;
      }
    }
  }
  return count;
}
