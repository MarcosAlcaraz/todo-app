import { randomUUID } from 'node:crypto';
import {
  addDays,
  isIsoDate,
  daysBetween,
  maskToWeekdays,
  nextOccurrence,
  parseRecurrence,
  weekdaysToMask,
  type RecurrenceUnit,
  isIsoTime,
  isPriority,
  MAX_TAGS_PER_TASK,
  MAX_TASKS_PER_LIST,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
  type TaskDto,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import { canOpenList, pruneListAccess } from '../../lib/access.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { positionAfter, positionBetween } from '../../lib/position.js';
import { normalizeForSearch } from '../../lib/search.js';
import { shiftDaysInZone } from '../../lib/zoned.js';
import * as relative from '../reminders/relative.js';
import * as lists from '../lists/repository.js';
import * as tagsRepo from '../tags/repository.js';
import { isUuid } from '../../lib/http.js';
import * as repo from './repository.js';

export type TaskFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'assignee_not_member' }
  | { ok: false; code: 'quota_exceeded' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'data_unreadable'; table: string; column: string; rowId: string };

type Parsed<T> = { value: T } | { problem: string };

export function parseTitle(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string') return { problem: 'title is required' };
  const title = raw.trim();
  if (title.length < 1 || title.length > TASK_TITLE_MAX) {
    return { problem: `title must be 1-${TASK_TITLE_MAX} characters` };
  }
  return { value: title };
}

/** Notes: string up to the limit, or null/empty to clear. */
export function parseNotes(raw: unknown): Parsed<string | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'string') return { problem: 'notes must be a string' };
  if (raw.length > TASK_NOTES_MAX)
    return { problem: `notes must be at most ${TASK_NOTES_MAX} characters` };
  return { value: raw === '' ? null : raw };
}

const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

/** Scheduling columns set by a create or update (task-scheduling). */
interface ScheduleSet {
  dueDate?: string | null;
  dueTime?: string | null;
  startDate?: string | null;
  someday?: boolean;
  priority?: number;
  repeatUnit?: RecurrenceUnit | null;
  repeatInterval?: number;
  repeatWeekdays?: number;
}

/**
 * Validates the scheduling fields present in `input`. A time needs a date (the one sent or, on update,
 * `currentDueDate`); clearing the date clears the time.
 */
export function parseSchedule(
  input: Record<string, unknown>,
  currentDueDate: string | null,
): { value: ScheduleSet } | { problem: string } {
  const set: ScheduleSet = {};
  if ('dueDate' in input) {
    if (input.dueDate !== null && !isIsoDate(input.dueDate)) {
      return { problem: 'dueDate must be YYYY-MM-DD or null' };
    }
    set.dueDate = input.dueDate as string | null;
    if (set.dueDate === null) set.dueTime = null;
  }
  if ('dueTime' in input) {
    if (input.dueTime !== null && !isIsoTime(input.dueTime)) {
      return { problem: 'dueTime must be HH:MM or null' };
    }
    const date = 'dueDate' in set ? set.dueDate : currentDueDate;
    if (input.dueTime !== null && !date) return { problem: 'dueTime needs a dueDate' };
    if (set.dueDate !== null) set.dueTime = input.dueTime as string | null;
  }
  if ('startDate' in input) {
    if (input.startDate !== null && !isIsoDate(input.startDate)) {
      return { problem: 'startDate must be YYYY-MM-DD or null' };
    }
    set.startDate = input.startDate as string | null;
  }
  if ('someday' in input) {
    if (typeof input.someday !== 'boolean') return { problem: 'someday must be a boolean' };
    set.someday = input.someday;
  }
  if ('priority' in input) {
    if (!isPriority(input.priority)) return { problem: 'priority must be an integer 0-4' };
    set.priority = input.priority;
  }
  if ('recurrence' in input) {
    const parsed = parseRecurrence(input.recurrence);
    if ('problem' in parsed) return { problem: parsed.problem };
    const rule = parsed.value;
    const date = 'dueDate' in set ? set.dueDate : currentDueDate;
    if (rule && !date) return { problem: 'recurrence needs a dueDate' };
    set.repeatUnit = rule?.unit ?? null;
    set.repeatInterval = rule?.interval ?? 1;
    set.repeatWeekdays = rule ? weekdaysToMask(rule.weekdays) : 0;
  }
  // Without a date there is nothing to repeat from.
  if (set.dueDate === null) set.repeatUnit = null;
  return { value: set };
}

/** `time` columns come back as `HH:MM:SS`; the contract uses `HH:MM`. */
const shortTime = (value: string | null) => (value ? value.slice(0, 5) : null);

export function createTaskService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.TaskRow, tagRows: tagsRepo.TagRow[] = []): TaskDto => ({
    id: row.id,
    listId: row.listId,
    title: cipher.decrypt(row.titleEnc, 'tasks', 'title', row.id),
    notes: row.notesEnc ? cipher.decrypt(row.notesEnc, 'tasks', 'notes', row.id) : null,
    completed: row.completedAt !== null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    subtaskTotal: row.subtaskTotal,
    subtaskDone: row.subtaskDone,
    reminder:
      row.reminderRemindAt && row.reminderTimeZone && row.reminderStatus
        ? {
            remindAt: row.reminderRemindAt.toISOString(),
            timeZone: row.reminderTimeZone,
            status: row.reminderStatus,
            beforeDue: row.reminderBeforeDue,
          }
        : null,
    starred: row.starred,
    tags: tagRows.map((t) => ({
      id: t.id,
      name: cipher.decrypt(t.nameEnc, 'tags', 'name', t.id),
      color: t.color,
    })),
    dueDate: row.dueDate,
    dueTime: shortTime(row.dueTime),
    startDate: row.startDate,
    someday: row.someday,
    priority: isPriority(row.priority) ? row.priority : 0,
    recurrence: row.repeatUnit
      ? {
          unit: row.repeatUnit,
          interval: row.repeatInterval,
          weekdays: maskToWeekdays(row.repeatWeekdays),
        }
      : null,
    assignee:
      row.assigneeId && row.assigneeName
        ? { id: row.assigneeId, username: row.assigneeName }
        : null,
  });

  /** DTO of a single row, or the failure to report when it cannot be decrypted. */
  const single = (row: repo.TaskRow, tagRows: tagsRepo.TagRow[] = []) => {
    try {
      return { ok: true, task: toDto(row, tagRows) } as const;
    } catch (error) {
      if (!(error instanceof DecryptionError)) throw error;
      return {
        ok: false,
        code: 'data_unreadable',
        table: 'tasks',
        column: 'title/notes',
        rowId: row.id,
      } as const satisfies TaskFailure;
    }
  };

  /**
   * Cross-list views: `today` and `upcoming` take the client's day (`today`, YYYY-MM-DD) and
   * `days` (1-31, default 7); `completed` takes `limit` (1-100, default 50) and `before` (ISO).
   */
  async function view(
    userId: string,
    kind: string,
    query: Record<string, unknown>,
    onUnreadable: (rowId: string) => void,
  ) {
    let filter: repo.ViewFilter;
    if (kind === 'today' || kind === 'upcoming') {
      if (!isIsoDate(query.today)) return invalid('today must be YYYY-MM-DD');
      if (kind === 'today') filter = { kind, today: query.today };
      else {
        const days = query.days === undefined ? 7 : Number(query.days);
        if (!Number.isInteger(days) || days < 1 || days > 31) return invalid('days must be 1-31');
        filter = { kind, today: query.today, until: addDays(query.today, days) };
      }
    } else if (kind === 'assigned') {
      filter = { kind };
    } else if (kind === 'completed') {
      const limit = query.limit === undefined ? 50 : Number(query.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        return invalid('limit must be 1-100');
      }
      let before: Date | null = null;
      if (query.before !== undefined) {
        before = typeof query.before === 'string' ? new Date(query.before) : new Date(NaN);
        if (Number.isNaN(before.getTime())) return invalid('before must be an ISO timestamp');
      }
      filter = { kind, limit, before };
    } else {
      return { ok: false, code: 'not_found' } as const satisfies TaskFailure;
    }
    const rows = await repo.tasksInView(db, userId, filter);
    const tagsByTask = await tagsRepo.tagsOfTasks(
      db,
      userId,
      rows.map((r) => r.id),
    );
    const out: TaskDto[] = [];
    for (const row of rows) {
      const result = single(row, tagsByTask.get(row.id));
      if (result.ok) out.push(result.task);
      else onUnreadable(row.id);
    }
    return { ok: true, tasks: out } as const;
  }

  /** Lists the tasks of an owned list; unreadable rows are omitted and reported to `onUnreadable`. */
  async function listTasks(
    userId: string,
    listId: string,
    onUnreadable: (rowId: string) => void,
    search: { q?: unknown; includeCompleted?: unknown } = {},
  ) {
    let needle: string | null = null;
    if (search.q !== undefined) {
      if (typeof search.q !== 'string') return invalid('q must be a string');
      const q = search.q.trim();
      if (q.length > TASK_TITLE_MAX)
        return invalid(`q must be at most ${TASK_TITLE_MAX} characters`);
      if (q) needle = normalizeForSearch(q);
    }
    if (!(await lists.findList(db, userId, listId))) {
      return { ok: false, code: 'not_found' } as const satisfies TaskFailure;
    }
    const tasks: TaskDto[] = [];
    const rows = await repo.tasksOfList(db, userId, listId, {
      pendingOnly: needle !== null && search.includeCompleted !== 'true',
    });
    if (needle !== null) {
      // Title and notes are encrypted at rest (ADR-004): decrypt here and filter in memory.
      const matches: repo.TaskRow[] = [];
      for (const row of rows) {
        try {
          const title = cipher.decrypt(row.titleEnc, 'tasks', 'title', row.id);
          const notes = row.notesEnc ? cipher.decrypt(row.notesEnc, 'tasks', 'notes', row.id) : '';
          if (
            normalizeForSearch(title).includes(needle) ||
            normalizeForSearch(notes).includes(needle)
          ) {
            matches.push(row);
          }
        } catch (error) {
          if (!(error instanceof DecryptionError)) throw error;
          onUnreadable(row.id);
        }
      }
      const tagsByTask = await tagsRepo.tagsOfTasks(
        db,
        userId,
        matches.map((r) => r.id),
      );
      for (const row of matches) {
        const result = single(row, tagsByTask.get(row.id));
        if (result.ok) tasks.push(result.task);
        else onUnreadable(row.id);
      }
      return { ok: true, tasks } as const;
    }
    // One query for the tags of every task of the list (no N+1).
    const tagsByTask = await tagsRepo.tagsOfTasks(
      db,
      userId,
      rows.map((r) => r.id),
    );
    for (const row of rows) {
      const result = single(row, tagsByTask.get(row.id));
      if (result.ok) tasks.push(result.task);
      else onUnreadable(row.id);
    }
    return { ok: true, tasks } as const;
  }

  async function create(
    userId: string,
    listId: string,
    input: { title: unknown; notes: unknown } & Record<string, unknown>,
  ) {
    const title = parseTitle(input.title);
    if ('problem' in title) return invalid(title.problem);
    const notes = parseNotes(input.notes);
    if ('problem' in notes) return invalid(notes.problem);
    const schedule = parseSchedule(input, null);
    if ('problem' in schedule) return invalid(schedule.problem);
    if (!(await lists.findList(db, userId, listId))) {
      return { ok: false, code: 'not_found' } as const;
    }
    if ((await repo.countTasks(db, listId)) >= MAX_TASKS_PER_LIST) {
      return { ok: false, code: 'quota_exceeded' } as const;
    }
    const id = randomUUID();
    const row = await repo.insertTask(db, {
      id,
      listId,
      userId,
      titleEnc: cipher.encrypt(title.value, 'tasks', 'title', id),
      notesEnc: notes.value === null ? null : cipher.encrypt(notes.value, 'tasks', 'notes', id),
      position: positionAfter(await repo.lastTaskPosition(db, listId)),
      ...schedule.value,
    });
    if (row.dueDate) {
      await relative.afterDueChange(
        db,
        userId,
        id,
        { dueDate: row.dueDate, dueTime: row.dueTime, completed: false },
        { hadDueDate: false },
      );
      return single((await repo.findTask(db, userId, id)) ?? row);
    }
    return single(row);
  }

  /** Task with its tags, read with one extra query. */
  async function withTags(userId: string, row: repo.TaskRow) {
    const tagsByTask = await tagsRepo.tagsOfTasks(db, userId, [row.id]);
    return single(row, tagsByTask.get(row.id));
  }

  async function get(userId: string, id: string) {
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const satisfies TaskFailure;
    return withTags(userId, row);
  }

  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateTask>[3] = {};
    let hadDueDate = false;
    if ('title' in input) {
      const title = parseTitle(input.title);
      if ('problem' in title) return invalid(title.problem);
      set.titleEnc = cipher.encrypt(title.value, 'tasks', 'title', id);
    }
    if ('notes' in input) {
      const notes = parseNotes(input.notes);
      if ('problem' in notes) return invalid(notes.problem);
      set.notesEnc =
        notes.value === null ? null : cipher.encrypt(notes.value, 'tasks', 'notes', id);
    }
    if ('completed' in input) {
      if (typeof input.completed !== 'boolean') return invalid('completed must be a boolean');
      set.completedAt = input.completed ? new Date() : null;
    }
    if ('starred' in input) {
      if (typeof input.starred !== 'boolean') return invalid('starred must be a boolean');
      set.starred = input.starred;
    }
    if (
      ['dueDate', 'dueTime', 'startDate', 'someday', 'priority', 'recurrence'].some(
        (k) => k in input,
      )
    ) {
      // A time or a rule alone needs the stored date, and a date change needs the previous one
      // (reminders-plus: a task that just got a date receives the default reminder).
      const needsCurrent = ['dueDate', 'dueTime', 'recurrence'].some((k) => k in input);
      const current = needsCurrent ? await repo.findTask(db, userId, id) : undefined;
      if (needsCurrent && !current) return { ok: false, code: 'not_found' } as const;
      hadDueDate = current?.dueDate != null;
      const schedule = parseSchedule(input, current?.dueDate ?? null);
      if ('problem' in schedule) return invalid(schedule.problem);
      Object.assign(set, schedule.value);
    }
    if ('assigneeId' in input) {
      // shared-lists: someone who can open the task's list, or null to unassign.
      if (input.assigneeId !== null && !isUuid(input.assigneeId)) {
        return invalid('assigneeId must be a uuid or null');
      }
      const assigneeId =
        input.assigneeId === null ? null : (input.assigneeId as string).toLowerCase();
      const current = await repo.findTask(db, userId, id);
      if (!current) return { ok: false, code: 'not_found' } as const;
      if (assigneeId !== null && !(await canOpenList(db, assigneeId, current.listId))) {
        return { ok: false, code: 'assignee_not_member' } as const;
      }
      set.assigneeId = assigneeId;
    }
    let destListId: string | undefined;
    if ('listId' in input) {
      if (!isUuid(input.listId)) return invalid('listId must be a uuid');
      destListId = (input.listId as string).toLowerCase();
      if (!(await lists.findList(db, userId, destListId))) {
        return { ok: false, code: 'not_found' } as const;
      }
      const current = await repo.findTask(db, userId, id);
      if (!current) return { ok: false, code: 'not_found' } as const;
      if (destListId === current.listId) {
        destListId = undefined; // same list: no-op, position stays
      } else if ((await repo.countTasks(db, destListId)) >= MAX_TASKS_PER_LIST) {
        return { ok: false, code: 'quota_exceeded' } as const;
      }
    }
    // `position` only changes when moving to another list (it lands at the end of the destination);
    // completing keeps the free-order slot (AC-30.2.5).
    let row: repo.TaskRow | undefined;
    if (!Object.keys(set).length && destListId === undefined) {
      row = await repo.findTask(db, userId, id);
    } else if ('completedAt' in set || destListId !== undefined) {
      // AC-60.3.5: completing cancels the pending reminder in the same transaction.
      const dest = destListId;
      row = await db.transaction(async (tx) => {
        const before = await repo.findTask(tx, userId, id);
        if (!before) return undefined;
        if (dest !== undefined) {
          set.listId = dest;
          set.position = positionAfter(await repo.lastTaskPosition(tx, dest));
        }
        const taskReminders = set.completedAt ? await repo.remindersOf(tx, id) : [];
        const updated = await repo.updateTask(tx, userId, id, set);
        // Moved to a list some people cannot open: their reminders, tags and assignment go.
        if (updated && dest !== undefined) await pruneListAccess(tx, dest);
        if (updated && set.completedAt) await repo.cancelPendingReminder(tx, id);
        if (updated && set.completedAt && before.completedAt === null && !before.nextTaskId) {
          const nextId = await spawnNext(tx, userId, { ...before, ...set }, taskReminders);
          if (nextId) await repo.updateTask(tx, userId, id, { nextTaskId: nextId });
        }
        if (updated && set.completedAt === null && before.nextTaskId) {
          // Reopening a recurring task takes back the occurrence it created, if still untouched.
          await repo.deleteTaskIfPending(tx, userId, before.nextTaskId);
          await repo.updateTask(tx, userId, id, { nextTaskId: null });
        }
        return updated && (await repo.findTask(tx, userId, id));
      });
    } else {
      row = await repo.updateTask(db, userId, id, set);
    }
    if (!row) return { ok: false, code: 'not_found' } as const;
    if ('dueDate' in set || 'dueTime' in set) {
      await relative.afterDueChange(
        db,
        userId,
        id,
        { dueDate: row.dueDate, dueTime: row.dueTime, completed: row.completedAt !== null },
        { hadDueDate },
      );
      row = (await repo.findTask(db, userId, id)) ?? row;
    }
    return withTags(userId, row);
  }

  /**
   * Creates the next occurrence of a recurring task being completed: same list (at the end), text,
   * star, priority, rule, tags and subtasks (pending), the next due date, the start date and
   * reminder moved by the same number of days. Skipped (null) when the list is full.
   */
  async function spawnNext(
    tx: repo.Executor,
    userId: string,
    task: repo.TaskRow,
    taskReminders: Awaited<ReturnType<typeof repo.remindersOf>>,
  ): Promise<string | null> {
    if (!task.repeatUnit || !task.dueDate) return null;
    if ((await repo.countTasks(tx, task.listId)) >= MAX_TASKS_PER_LIST) return null;
    const rule = {
      unit: task.repeatUnit,
      interval: task.repeatInterval,
      weekdays: maskToWeekdays(task.repeatWeekdays),
    };
    const nextDue = nextOccurrence(rule, task.dueDate);
    const delta = daysBetween(task.dueDate, nextDue);
    const id = randomUUID();
    const title = cipher.decrypt(task.titleEnc, 'tasks', 'title', task.id);
    const notes = task.notesEnc ? cipher.decrypt(task.notesEnc, 'tasks', 'notes', task.id) : null;
    await repo.insertTask(tx, {
      id,
      userId,
      listId: task.listId,
      titleEnc: cipher.encrypt(title, 'tasks', 'title', id),
      notesEnc: notes === null ? null : cipher.encrypt(notes, 'tasks', 'notes', id),
      position: positionAfter(await repo.lastTaskPosition(tx, task.listId)),
      dueDate: nextDue,
      dueTime: task.dueTime,
      startDate: task.startDate ? addDays(task.startDate, delta) : null,
      someday: false,
      priority: task.priority,
      starred: task.starred,
      repeatUnit: task.repeatUnit,
      repeatInterval: task.repeatInterval,
      repeatWeekdays: task.repeatWeekdays,
      assigneeId: task.assigneeId,
    });
    await repo.copyTaskTags(tx, task.id, id);
    const subs = await repo.subtasksOf(tx, task.id);
    await repo.insertSubtasks(
      tx,
      subs.map((s) => {
        const subId = randomUUID();
        const subTitle = cipher.decrypt(s.titleEnc, 'subtasks', 'title', s.id);
        return {
          id: subId,
          taskId: id,
          userId,
          titleEnc: cipher.encrypt(subTitle, 'subtasks', 'title', subId),
          position: s.position,
        };
      }),
    );
    // Every person's reminder comes along: a relative one follows the new date, a fixed one moves by
    // the same number of days.
    for (const reminder of taskReminders) {
      const remindAt =
        reminder.beforeDueMinutes !== null
          ? relative.relativeInstant(
              nextDue,
              task.dueTime,
              reminder.beforeDueMinutes,
              reminder.timeZone,
            )
          : shiftDaysInZone(reminder.remindAt, delta, reminder.timeZone);
      await repo.insertReminder(tx, {
        taskId: id,
        userId: reminder.userId,
        remindAt,
        timeZone: reminder.timeZone,
        beforeDueMinutes: reminder.beforeDueMinutes,
        status: remindAt > new Date() ? 'pending' : 'missed',
      });
    }
    return id;
  }

  /** Replaces the tag set of a task (idempotent); foreign or missing tag or task => not_found. */
  async function setTags(userId: string, id: string, rawIds: unknown) {
    if (!Array.isArray(rawIds)) return invalid('tagIds must be an array');
    if (!rawIds.every(isUuid)) return invalid('tagIds must be uuids');
    const tagIds = [...new Set(rawIds.map((v) => (v as string).toLowerCase()))];
    if (tagIds.length > MAX_TAGS_PER_TASK) {
      return invalid(`a task takes at most ${MAX_TAGS_PER_TASK} tags`);
    }
    if (!(await repo.findTask(db, userId, id))) return { ok: false, code: 'not_found' } as const;
    const owned = await tagsRepo.ownedTagIds(db, userId, tagIds);
    if (tagIds.some((t) => !owned.has(t))) return { ok: false, code: 'not_found' } as const;
    await tagsRepo.replaceTaskTags(db, userId, id, tagIds);
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const;
    return withTags(userId, row);
  }

  /**
   * Puts a task in front of `beforeId` (null = end of the list) by rewriting only its own
   * `position`; the neighbours are read, never written.
   */
  async function move(userId: string, id: string, rawBeforeId: unknown) {
    if (rawBeforeId !== null && !isUuid(rawBeforeId)) {
      return invalid('beforeId must be a uuid or null');
    }
    const beforeId = rawBeforeId === null ? null : (rawBeforeId as string).toLowerCase();
    if (beforeId === id.toLowerCase()) return invalid('beforeId must be another task');
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const;
    let prev: string | null;
    let next: string | null = null;
    if (beforeId === null) {
      prev = (await repo.lastPositionExcept(db, row.listId, row.id)) ?? null;
    } else {
      const target = await repo.findTask(db, userId, beforeId);
      if (!target || target.listId !== row.listId) return { ok: false, code: 'not_found' } as const;
      next = target.position;
      prev = (await repo.positionBefore(db, row.listId, row.id, next)) ?? null;
    }
    const moved = await repo.moveTask(db, userId, row.id, positionBetween(prev, next));
    if (!moved) return { ok: false, code: 'not_found' } as const;
    return withTags(userId, moved);
  }

  async function remove(userId: string, id: string) {
    return (await repo.deleteTask(db, userId, id))
      ? ({ ok: true } as const)
      : ({ ok: false, code: 'not_found' } as const);
  }

  return { listTasks, view, create, get, update, setTags, move, remove };
}
