import { randomUUID } from 'node:crypto';
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  LIST_NAME_MAX,
  MAX_LISTS,
  MAX_SUBTASKS_PER_TASK,
  MAX_TAGS_PER_TASK,
  MAX_TAGS_PER_USER,
  MAX_TASKS_PER_LIST,
  TAG_COLORS,
  TAG_NAME_MAX,
  maskToWeekdays,
  type ExportFile,
  type ExportList,
  type ExportTask,
  type ImportResult,
} from '@todo/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { lists, reminders, subtasks, tags, taskTags, tasks } from '../../db/schema.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { positionAfter } from '../../lib/position.js';
import { lastListPosition } from '../lists/repository.js';
import { relativeInstant } from '../reminders/relative.js';
import { lastTagPosition } from '../tags/repository.js';
import { parseNotes, parseSchedule, parseTitle } from '../tasks/service.js';

const byPositionC = (
  column: typeof lists.position | typeof tasks.position | typeof tags.position,
) => sql`${column} COLLATE "C"`;
const HEX = /^#[0-9a-fA-F]{6}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Undecryptable values are reported and left out of the export (never the whole export fails). */
export type SkipFn = (info: { table: string; column: string; rowId: string }) => void;

type Problem = { ok: false; code: 'invalid_input' | 'quota_exceeded'; detail: string };
const problem = (detail: string, code: Problem['code'] = 'invalid_input'): Problem => ({
  ok: false,
  code,
  detail,
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isTimeZone = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** A validated task ready to insert. */
interface PlannedTask {
  title: string;
  notes: string | null;
  completedAt: Date | null;
  starred: boolean;
  schedule: Exclude<ReturnType<typeof parseSchedule>, { problem: string }>['value'];
  tags: string[];
  subtasks: { title: string; completed: boolean }[];
  reminder: { remindAt: Date; timeZone: string; beforeDue: number | null } | null;
}

interface PlannedList {
  name: string;
  color: string | null;
  archived: boolean;
  reusable: boolean;
  parent: number | null;
  tasks: PlannedTask[];
}

export function createTransferService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  /**
   * Everything the account holds, in the portable format: the user's own lists with all their tasks
   * (also those other members added), and the user's tags and reminders on them. Lists shared with
   * the user are exported by their owner (shared-lists).
   */
  async function exportAll(userId: string, skip: SkipFn): Promise<ExportFile> {
    const ownTasks = sql`(SELECT t.id FROM tasks t JOIN lists l ON l.id = t.list_id WHERE l.user_id = ${userId})`;
    const listRows = await db
      .select()
      .from(lists)
      .where(eq(lists.userId, userId))
      .orderBy(byPositionC(lists.position), asc(lists.id));
    const taskRows = await db
      .select()
      .from(tasks)
      .where(sql`${tasks.listId} IN (SELECT l.id FROM lists l WHERE l.user_id = ${userId})`)
      .orderBy(byPositionC(tasks.position), asc(tasks.id));
    const subtaskRows = await db
      .select()
      .from(subtasks)
      .where(sql`${subtasks.taskId} IN ${ownTasks}`)
      .orderBy(sql`${subtasks.position} COLLATE "C"`, asc(subtasks.id));
    const tagRows = await db
      .select()
      .from(tags)
      .where(eq(tags.userId, userId))
      .orderBy(byPositionC(tags.position), asc(tags.id));
    const links = await db
      .select()
      .from(taskTags)
      .where(and(eq(taskTags.userId, userId), sql`${taskTags.taskId} IN ${ownTasks}`));
    const reminderRows = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.userId, userId), sql`${reminders.taskId} IN ${ownTasks}`));

    const read = (table: string, column: string, rowId: string, value: string): string | null => {
      try {
        return cipher.decrypt(value, table, column, rowId);
      } catch {
        skip({ table, column, rowId });
        return null;
      }
    };

    const tagName = new Map<string, string>();
    const exportTags = tagRows.flatMap((tag) => {
      const name = read('tags', 'name', tag.id, tag.nameEnc);
      if (name === null) return [];
      tagName.set(tag.id, name);
      return [{ name, color: tag.color }];
    });
    const tagsOf = new Map<string, string[]>();
    for (const link of links) {
      const name = tagName.get(link.tagId);
      if (name) tagsOf.set(link.taskId, [...(tagsOf.get(link.taskId) ?? []), name]);
    }
    const subtasksOf = new Map<string, ExportTask['subtasks']>();
    for (const sub of subtaskRows) {
      const title = read('subtasks', 'title', sub.id, sub.titleEnc);
      if (title === null) continue;
      subtasksOf.set(sub.taskId, [
        ...(subtasksOf.get(sub.taskId) ?? []),
        { title, completed: sub.completed },
      ]);
    }
    const reminderOf = new Map(reminderRows.map((r) => [r.taskId, r]));

    const tasksOf = new Map<string, ExportTask[]>();
    for (const row of taskRows) {
      const title = read('tasks', 'title', row.id, row.titleEnc);
      if (title === null) continue;
      const notes = row.notesEnc === null ? null : read('tasks', 'notes', row.id, row.notesEnc);
      const reminder = reminderOf.get(row.id);
      tasksOf.set(row.listId, [
        ...(tasksOf.get(row.listId) ?? []),
        {
          title,
          notes,
          completed: row.completedAt !== null,
          completedAt: row.completedAt?.toISOString() ?? null,
          starred: row.starred,
          dueDate: row.dueDate,
          dueTime: row.dueTime ? row.dueTime.slice(0, 5) : null,
          startDate: row.startDate,
          someday: row.someday,
          priority: row.priority,
          recurrence: row.repeatUnit
            ? {
                unit: row.repeatUnit,
                interval: row.repeatInterval,
                weekdays: maskToWeekdays(row.repeatWeekdays),
              }
            : null,
          tags: tagsOf.get(row.id) ?? [],
          subtasks: subtasksOf.get(row.id) ?? [],
          reminder:
            reminder && reminder.status === 'pending'
              ? {
                  remindAt: reminder.remindAt.toISOString(),
                  timeZone: reminder.timeZone,
                  beforeDue: reminder.beforeDueMinutes,
                }
              : null,
        },
      ]);
    }

    const kept = listRows.flatMap((list) => {
      const name = read('lists', 'name', list.id, list.nameEnc);
      return name === null ? [] : [{ list, name }];
    });
    const indexOf = new Map(kept.map(({ list }, i) => [list.id, i]));
    const exportLists: ExportList[] = kept.map(({ list, name }) => ({
      name,
      color: list.color,
      archived: list.archivedAt !== null,
      reusable: list.reusable,
      inbox: list.inbox,
      parent: list.parentId ? (indexOf.get(list.parentId) ?? null) : null,
      tasks: tasksOf.get(list.id) ?? [],
    }));

    return {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      lists: exportLists,
      tags: exportTags,
    };
  }

  /** One row per task, for spreadsheets. */
  async function exportCsv(userId: string, skip: SkipFn): Promise<string> {
    const data = await exportAll(userId, skip);
    const cell = (value: string | number | boolean | null) => {
      const text = value === null ? '' : String(value);
      // Quote everything that needs it and defuse formulas in spreadsheet apps.
      const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const header = [
      'list',
      'title',
      'notes',
      'completed',
      'completed_at',
      'starred',
      'due_date',
      'due_time',
      'start_date',
      'someday',
      'priority',
      'tags',
      'subtasks',
    ];
    const lines = [header.join(',')];
    for (const list of data.lists) {
      for (const task of list.tasks) {
        lines.push(
          [
            list.name,
            task.title,
            task.notes,
            task.completed,
            task.completedAt,
            task.starred,
            task.dueDate,
            task.dueTime,
            task.startDate,
            task.someday,
            task.priority,
            task.tags.join('; '),
            task.subtasks.map((s) => `${s.completed ? '[x]' : '[ ]'} ${s.title}`).join('; '),
          ]
            .map(cell)
            .join(','),
        );
      }
    }
    return `${lines.join('\r\n')}\r\n`;
  }

  /** Checks the whole file before touching the database. */
  function plan(
    raw: unknown,
    now: Date,
  ): { ok: true; lists: PlannedList[]; tags: Map<string, string> } | Problem {
    if (!isRecord(raw) || raw.format !== EXPORT_FORMAT) {
      return problem(`not an ${EXPORT_FORMAT} file`);
    }
    if (raw.version !== EXPORT_VERSION)
      return problem(`unsupported version ${String(raw.version)}`);
    if (!Array.isArray(raw.lists) || !Array.isArray(raw.tags)) {
      return problem('lists and tags must be arrays');
    }

    const tagColors = new Map<string, string>(); // lower-case name → color
    const tagNames = new Map<string, string>(); // lower-case name → name as written
    for (const [i, tag] of raw.tags.entries()) {
      if (!isRecord(tag) || typeof tag.name !== 'string') return problem(`tags[${i}] needs a name`);
      const name = tag.name.trim();
      if (name.length < 1 || name.length > TAG_NAME_MAX) return problem(`tags[${i}].name length`);
      const color =
        typeof tag.color === 'string' && HEX.test(tag.color)
          ? tag.color.toLowerCase()
          : TAG_COLORS[0]!;
      tagColors.set(name.toLowerCase(), color);
      tagNames.set(name.toLowerCase(), name);
    }

    const planned: PlannedList[] = [];
    for (const [i, list] of raw.lists.entries()) {
      const at = `lists[${i}]`;
      if (!isRecord(list) || typeof list.name !== 'string') return problem(`${at} needs a name`);
      const name = list.name.trim();
      if (name.length < 1 || name.length > LIST_NAME_MAX) return problem(`${at}.name length`);
      const parent = list.parent ?? null;
      if (parent !== null) {
        if (
          !Number.isInteger(parent) ||
          (parent as number) < 0 ||
          (parent as number) >= raw.lists.length ||
          parent === i
        ) {
          return problem(`${at}.parent must be another list's index or null`);
        }
        const target = raw.lists[parent as number] as Record<string, unknown> | undefined;
        if (isRecord(target) && target.parent !== null && target.parent !== undefined) {
          return problem(`${at}.parent: lists nest one level only`);
        }
      }
      const color =
        typeof list.color === 'string' &&
        (TAG_COLORS as readonly string[]).includes(list.color.toLowerCase())
          ? list.color.toLowerCase()
          : null;
      if (!Array.isArray(list.tasks)) return problem(`${at}.tasks must be an array`);
      if (list.tasks.length > MAX_TASKS_PER_LIST) {
        return problem(`${at} has more than ${MAX_TASKS_PER_LIST} tasks`, 'quota_exceeded');
      }
      const plannedTasks: PlannedTask[] = [];
      for (const [j, task] of list.tasks.entries()) {
        const where = `${at}.tasks[${j}]`;
        if (!isRecord(task)) return problem(`${where} must be an object`);
        const title = parseTitle(task.title);
        if ('problem' in title) return problem(`${where}: ${title.problem}`);
        const notes = parseNotes(task.notes);
        if ('problem' in notes) return problem(`${where}: ${notes.problem}`);
        const schedule = parseSchedule(
          {
            dueDate: task.dueDate ?? null,
            dueTime: task.dueTime ?? null,
            startDate: task.startDate ?? null,
            someday: task.someday ?? false,
            priority: task.priority ?? 0,
            recurrence: task.recurrence ?? null,
          },
          null,
        );
        if ('problem' in schedule) return problem(`${where}: ${schedule.problem}`);
        const completed = task.completed === true;
        const doneAt =
          typeof task.completedAt === 'string' && ISO_INSTANT.test(task.completedAt)
            ? new Date(task.completedAt)
            : now;
        const taskTagsRaw = Array.isArray(task.tags) ? task.tags : [];
        const tagList: string[] = [];
        for (const tagRaw of taskTagsRaw) {
          if (typeof tagRaw !== 'string') return problem(`${where}.tags must be names`);
          const tag = tagRaw.trim();
          if (tag.length < 1 || tag.length > TAG_NAME_MAX) return problem(`${where}.tags length`);
          const key = tag.toLowerCase();
          if (!tagNames.has(key)) {
            tagNames.set(key, tag);
            tagColors.set(key, TAG_COLORS[0]!);
          }
          if (!tagList.includes(key)) tagList.push(key);
        }
        if (tagList.length > MAX_TAGS_PER_TASK) {
          return problem(`${where} has more than ${MAX_TAGS_PER_TASK} tags`, 'quota_exceeded');
        }
        const subRaw = Array.isArray(task.subtasks) ? task.subtasks : [];
        if (subRaw.length > MAX_SUBTASKS_PER_TASK) {
          return problem(
            `${where} has more than ${MAX_SUBTASKS_PER_TASK} subtasks`,
            'quota_exceeded',
          );
        }
        const subs: PlannedTask['subtasks'] = [];
        for (const [k, sub] of subRaw.entries()) {
          if (!isRecord(sub)) return problem(`${where}.subtasks[${k}] must be an object`);
          const subTitle = parseTitle(sub.title);
          if ('problem' in subTitle) return problem(`${where}.subtasks[${k}]: ${subTitle.problem}`);
          subs.push({ title: subTitle.value, completed: sub.completed === true });
        }
        // Reminders come back only if they can still ring.
        let reminder: PlannedTask['reminder'] = null;
        if (!completed && isRecord(task.reminder) && isTimeZone(task.reminder.timeZone)) {
          const before = task.reminder.beforeDue;
          const due = schedule.value.dueDate;
          let remindAt: Date | null = null;
          let beforeDue: number | null = null;
          if (
            Number.isInteger(before) &&
            (before as number) >= 0 &&
            (before as number) <= 10080 &&
            due
          ) {
            beforeDue = before as number;
            remindAt = relativeInstant(
              due,
              schedule.value.dueTime ?? null,
              beforeDue,
              task.reminder.timeZone,
            );
          } else if (
            typeof task.reminder.remindAt === 'string' &&
            ISO_INSTANT.test(task.reminder.remindAt)
          ) {
            remindAt = new Date(task.reminder.remindAt);
          }
          if (remindAt && remindAt.getTime() > now.getTime()) {
            reminder = { remindAt, timeZone: task.reminder.timeZone, beforeDue };
          }
        }
        plannedTasks.push({
          title: title.value,
          notes: notes.value,
          completedAt: completed ? doneAt : null,
          starred: task.starred === true,
          schedule: schedule.value,
          tags: tagList,
          subtasks: subs,
          reminder,
        });
      }
      planned.push({
        name,
        color,
        archived: list.archived === true,
        reusable: list.reusable === true,
        parent: parent as number | null,
        tasks: plannedTasks,
      });
    }
    const names = new Map(
      [...tagNames].map(([key, name]) => [key, `${name}\u0000${tagColors.get(key)}`]),
    );
    return { ok: true, lists: planned, tags: names };
  }

  /**
   * Adds the file's lists, tasks and tags to the account (nothing is replaced): tags with a name
   * the account already has are reused; the imported «Inbox» becomes a normal list.
   */
  async function importAll(
    userId: string,
    raw: unknown,
  ): Promise<{ ok: true; result: ImportResult } | Problem> {
    const now = new Date();
    const checked = plan(raw, now);
    if (!checked.ok) return checked;

    return db.transaction(async (tx) => {
      const [{ count: listCount } = { count: 0 }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(lists)
        .where(eq(lists.userId, userId));
      if (listCount + checked.lists.length > MAX_LISTS) {
        return problem(`an account holds at most ${MAX_LISTS} lists`, 'quota_exceeded');
      }

      // Tags: reuse by case-insensitive name, create the rest.
      const existing = await tx.select().from(tags).where(eq(tags.userId, userId));
      const tagId = new Map<string, string>();
      for (const tag of existing) {
        try {
          tagId.set(cipher.decrypt(tag.nameEnc, 'tags', 'name', tag.id).toLowerCase(), tag.id);
        } catch {
          // An unreadable tag cannot be matched; a new one is created if needed.
        }
      }
      const newTags: (typeof tags.$inferInsert)[] = [];
      let tagPosition = await lastTagPosition(tx, userId);
      for (const [key, packed] of checked.tags) {
        if (tagId.has(key)) continue;
        const [name, color] = packed.split('\u0000') as [string, string];
        const id = randomUUID();
        tagPosition = positionAfter(tagPosition);
        newTags.push({
          id,
          userId,
          nameEnc: cipher.encrypt(name, 'tags', 'name', id),
          color,
          position: tagPosition,
        });
        tagId.set(key, id);
      }
      if (existing.length + newTags.length > MAX_TAGS_PER_USER) {
        return problem(`an account holds at most ${MAX_TAGS_PER_USER} tags`, 'quota_exceeded');
      }
      if (newTags.length > 0) await tx.insert(tags).values(newTags);

      // Lists (parents first, so the self reference exists), then their tasks.
      const ids = checked.lists.map(() => randomUUID());
      let listPosition = await lastListPosition(tx, userId);
      const listValues = checked.lists.map((list, i) => {
        listPosition = positionAfter(listPosition);
        return {
          id: ids[i]!,
          userId,
          nameEnc: cipher.encrypt(list.name, 'lists', 'name', ids[i]!),
          position: listPosition,
          color: list.color,
          archivedAt: list.archived ? now : null,
          reusable: list.reusable,
        };
      });
      if (listValues.length > 0) await tx.insert(lists).values(listValues);
      for (const [i, list] of checked.lists.entries()) {
        if (list.parent !== null) {
          await tx.update(lists).set({ parentId: ids[list.parent]! }).where(eq(lists.id, ids[i]!));
        }
      }

      const result: ImportResult = {
        lists: checked.lists.length,
        tasks: 0,
        subtasks: 0,
        tags: newTags.length,
        reminders: 0,
      };
      for (const [i, list] of checked.lists.entries()) {
        let position: string | undefined;
        const taskValues: (typeof tasks.$inferInsert)[] = [];
        const subtaskValues: (typeof subtasks.$inferInsert)[] = [];
        const linkValues: (typeof taskTags.$inferInsert)[] = [];
        const reminderValues: (typeof reminders.$inferInsert)[] = [];
        for (const task of list.tasks) {
          const id = randomUUID();
          position = positionAfter(position);
          taskValues.push({
            id,
            listId: ids[i]!,
            userId,
            titleEnc: cipher.encrypt(task.title, 'tasks', 'title', id),
            notesEnc: task.notes === null ? null : cipher.encrypt(task.notes, 'tasks', 'notes', id),
            starred: task.starred,
            completedAt: task.completedAt,
            position,
            ...task.schedule,
          });
          let subPosition: string | undefined;
          for (const sub of task.subtasks) {
            const subId = randomUUID();
            subPosition = positionAfter(subPosition);
            subtaskValues.push({
              id: subId,
              taskId: id,
              userId,
              titleEnc: cipher.encrypt(sub.title, 'subtasks', 'title', subId),
              completed: sub.completed,
              position: subPosition,
            });
          }
          for (const key of task.tags)
            linkValues.push({ taskId: id, tagId: tagId.get(key)!, userId });
          if (task.reminder) {
            reminderValues.push({
              taskId: id,
              userId,
              remindAt: task.reminder.remindAt,
              timeZone: task.reminder.timeZone,
              beforeDueMinutes: task.reminder.beforeDue,
            });
          }
        }
        // Chunks keep each statement well under PostgreSQL's parameter limit.
        for (let k = 0; k < taskValues.length; k += 500)
          await tx.insert(tasks).values(taskValues.slice(k, k + 500));
        for (let k = 0; k < subtaskValues.length; k += 1000)
          await tx.insert(subtasks).values(subtaskValues.slice(k, k + 1000));
        for (let k = 0; k < linkValues.length; k += 2000)
          await tx.insert(taskTags).values(linkValues.slice(k, k + 2000));
        for (let k = 0; k < reminderValues.length; k += 1000)
          await tx.insert(reminders).values(reminderValues.slice(k, k + 1000));
        result.tasks += taskValues.length;
        result.subtasks += subtaskValues.length;
        result.reminders += reminderValues.length;
      }
      return { ok: true as const, result };
    });
  }

  return { exportAll, exportCsv, importAll };
}
