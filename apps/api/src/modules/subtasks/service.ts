import { randomUUID } from 'node:crypto';
import {
  MAX_SUBTASKS_PER_TASK,
  MAX_TASKS_PER_LIST,
  TASK_TITLE_MAX,
  type SubtaskDto,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { isUuid } from '../../lib/http.js';
import { positionAfter, positionBetween } from '../../lib/position.js';
import * as lists from '../lists/repository.js';
import * as tasks from '../tasks/repository.js';
import * as repo from './repository.js';

export type SubtaskFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'quota_exceeded' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'data_unreadable'; table: string; column: string; rowId: string };

const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

function parseTitle(raw: unknown): { value: string } | { problem: string } {
  if (typeof raw !== 'string') return { problem: 'title is required' };
  const title = raw.trim();
  if (title.length < 1 || title.length > TASK_TITLE_MAX) {
    return { problem: `title must be 1-${TASK_TITLE_MAX} characters` };
  }
  return { value: title };
}

export function createSubtaskService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.SubtaskRow): SubtaskDto => ({
    id: row.id,
    taskId: row.taskId,
    title: cipher.decrypt(row.titleEnc, 'subtasks', 'title', row.id),
    completed: row.completed,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
  });

  const single = (row: repo.SubtaskRow) => {
    try {
      return { ok: true, subtask: toDto(row) } as const;
    } catch (error) {
      if (!(error instanceof DecryptionError)) throw error;
      return {
        ok: false,
        code: 'data_unreadable',
        table: 'subtasks',
        column: 'title',
        rowId: row.id,
      } as const satisfies SubtaskFailure;
    }
  };

  const notFound = { ok: false, code: 'not_found' } as const satisfies SubtaskFailure;

  /** Subtasks of an owned task; unreadable rows are omitted and reported to `onUnreadable`. */
  async function list(userId: string, taskId: string, onUnreadable: (rowId: string) => void) {
    if (!(await tasks.findTask(db, userId, taskId))) return notFound;
    const result: SubtaskDto[] = [];
    for (const row of await repo.subtasksOfTask(db, userId, taskId)) {
      const one = single(row);
      if (one.ok) result.push(one.subtask);
      else onUnreadable(row.id);
    }
    return { ok: true, subtasks: result } as const;
  }

  async function create(userId: string, taskId: string, input: { title: unknown }) {
    const title = parseTitle(input.title);
    if ('problem' in title) return invalid(title.problem);
    if (!(await tasks.findTask(db, userId, taskId))) return notFound;
    if ((await repo.countSubtasks(db, taskId)) >= MAX_SUBTASKS_PER_TASK) {
      return { ok: false, code: 'quota_exceeded' } as const satisfies SubtaskFailure;
    }
    const id = randomUUID();
    const row = await repo.insertSubtask(db, {
      id,
      taskId,
      userId,
      titleEnc: cipher.encrypt(title.value, 'subtasks', 'title', id),
      position: positionAfter(await repo.lastSubtaskPosition(db, taskId)),
    });
    return single(row);
  }

  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateSubtask>[3] = {};
    if ('title' in input) {
      const title = parseTitle(input.title);
      if ('problem' in title) return invalid(title.problem);
      set.titleEnc = cipher.encrypt(title.value, 'subtasks', 'title', id);
    }
    if ('completed' in input) {
      if (typeof input.completed !== 'boolean') return invalid('completed must be a boolean');
      set.completed = input.completed;
    }
    // `position` is never touched: completing keeps the insertion order.
    const row = Object.keys(set).length
      ? await repo.updateSubtask(db, userId, id, set)
      : await repo.findSubtask(db, userId, id);
    if (!row) return notFound;
    return single(row);
  }

  async function remove(userId: string, id: string) {
    return (await repo.deleteSubtask(db, userId, id)) ? ({ ok: true } as const) : notFound;
  }

  const quota = { ok: false, code: 'quota_exceeded' } as const satisfies SubtaskFailure;

  /** Readable subtasks of every task of a list; unreadable rows go to `onUnreadable`. */
  async function listOfList(userId: string, listId: string, onUnreadable: (rowId: string) => void) {
    if (!(await lists.findList(db, userId, listId))) return notFound;
    const result: SubtaskDto[] = [];
    for (const row of await repo.subtasksOfList(db, userId, listId)) {
      const one = single(row);
      if (one.ok) result.push(one.subtask);
      else onUnreadable(row.id);
    }
    return { ok: true, subtasks: result } as const;
  }

  /** The positions around `beforeId` (null = the end) among `rows`; undefined when it is not there. */
  function slot(rows: { id: string; position: string }[], beforeId: string | null) {
    const at = beforeId === null ? rows.length : rows.findIndex((r) => r.id === beforeId);
    if (at < 0) return undefined;
    return { prev: rows[at - 1]?.position ?? null, next: rows[at]?.position ?? null };
  }

  const uuid = (raw: unknown) => (isUuid(raw) ? (raw as string).toLowerCase() : null);

  /**
   * Turns a task into a subtask of another task of its list. A subtask only has a title and a
   * state: notes, dates, tags, reminders and assignment go with the task (the clients ask first).
   * There is one level, so its own subtasks follow it as siblings.
   */
  async function nest(userId: string, id: string, input: Record<string, unknown>) {
    const parentId = uuid(input.parentId);
    const beforeId = input.beforeId === null ? null : uuid(input.beforeId);
    if (!parentId) return invalid('parentId must be a uuid');
    if (input.beforeId !== null && !beforeId) return invalid('beforeId must be a uuid or null');
    if (parentId === id.toLowerCase()) return invalid('a task cannot be its own subtask');
    return db.transaction(async (tx) => {
      const task = await tasks.findTask(tx, userId, id);
      const parent = await tasks.findTask(tx, userId, parentId);
      if (!task || !parent || task.listId !== parent.listId) return notFound;
      const siblings = await repo.subtasksOfTask(tx, userId, parentId);
      const own = await repo.subtasksOfTask(tx, userId, task.id);
      if (siblings.length + own.length + 1 > MAX_SUBTASKS_PER_TASK) return quota;
      const around = slot(siblings, beforeId);
      if (!around) return notFound;
      let title: string;
      try {
        title = cipher.decrypt(task.titleEnc, 'tasks', 'title', task.id);
      } catch (error) {
        if (!(error instanceof DecryptionError)) throw error;
        const at = { table: 'tasks', column: 'title', rowId: task.id };
        return { ok: false, code: 'data_unreadable', ...at } as const satisfies SubtaskFailure;
      }
      const newId = randomUUID();
      let position = positionBetween(around.prev, around.next);
      const row = await repo.insertSubtask(tx, {
        id: newId,
        taskId: parentId,
        userId: task.userId,
        titleEnc: cipher.encrypt(title, 'subtasks', 'title', newId),
        completed: task.completedAt !== null,
        position,
      });
      for (const child of own) {
        position = positionBetween(position, around.next);
        await repo.updateSubtask(tx, userId, child.id, { taskId: parentId, position });
      }
      await tasks.deleteTask(tx, userId, task.id);
      return single(row);
    });
  }

  /** Reorders a subtask, or hands it to another task of the same list. */
  async function move(userId: string, id: string, input: Record<string, unknown>) {
    const taskId = uuid(input.taskId);
    const beforeId = input.beforeId === null ? null : uuid(input.beforeId);
    if (!taskId) return invalid('taskId must be a uuid');
    if (input.beforeId !== null && !beforeId) return invalid('beforeId must be a uuid or null');
    return db.transaction(async (tx) => {
      const row = await repo.findSubtask(tx, userId, id);
      const from = row && (await tasks.findTask(tx, userId, row.taskId));
      const dest = await tasks.findTask(tx, userId, taskId);
      if (!row || !from || !dest || from.listId !== dest.listId) return notFound;
      const siblings = (await repo.subtasksOfTask(tx, userId, taskId)).filter(
        (s) => s.id !== row.id,
      );
      if (siblings.length >= MAX_SUBTASKS_PER_TASK) return quota;
      const around = slot(siblings, beforeId);
      if (!around) return notFound;
      const position = positionBetween(around.prev, around.next);
      const moved = await repo.updateSubtask(tx, userId, id, { taskId, position });
      return moved ? single(moved) : notFound;
    });
  }

  /** Turns a subtask into a task and answers with the new task's id. */
  async function promote(userId: string, id: string, input: Record<string, unknown>) {
    const rawBefore = input.beforeId ?? null;
    const beforeId = rawBefore === null ? null : uuid(rawBefore);
    if (rawBefore !== null && !beforeId) return invalid('beforeId must be a uuid or null');
    const wantedList = input.listId === undefined ? undefined : uuid(input.listId);
    if (wantedList === null) return invalid('listId must be a uuid');
    return db.transaction(async (tx) => {
      const row = await repo.findSubtask(tx, userId, id);
      const parent = row && (await tasks.findTask(tx, userId, row.taskId));
      if (!row || !parent) return notFound;
      const listId = wantedList ?? parent.listId;
      if (!(await lists.findList(tx, userId, listId))) return notFound;
      if ((await tasks.countTasks(tx, listId)) >= MAX_TASKS_PER_LIST) return quota;
      let position: string;
      if (beforeId === null) {
        position = positionAfter(await tasks.lastTaskPosition(tx, listId));
      } else {
        const next = await tasks.findTask(tx, userId, beforeId);
        if (!next || next.listId !== listId) return notFound;
        const prev = await tasks.positionBefore(tx, listId, row.id, next.position);
        position = positionBetween(prev ?? null, next.position);
      }
      const read = single(row);
      if (!read.ok) return read;
      const taskId = randomUUID();
      await tasks.insertTask(tx, {
        id: taskId,
        listId,
        userId: row.userId,
        titleEnc: cipher.encrypt(read.subtask.title, 'tasks', 'title', taskId),
        notesEnc: null,
        position,
      });
      if (row.completed) {
        await tasks.updateTask(tx, userId, taskId, { completedAt: new Date() });
      }
      await repo.deleteSubtask(tx, userId, id);
      return { ok: true, taskId } as const;
    });
  }

  return { list, listOfList, create, update, remove, nest, move, promote };
}
