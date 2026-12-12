import { randomUUID } from 'node:crypto';
import { MAX_SUBTASKS_PER_TASK, TASK_TITLE_MAX, type SubtaskDto } from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { positionAfter } from '../../lib/position.js';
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

  return { list, create, update, remove };
}
